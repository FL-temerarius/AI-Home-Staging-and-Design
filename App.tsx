/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { generateCompositeImage } from './services/geminiService';
import { Product } from './types';
import Header from './components/Header';
import ImageUploader from './components/ImageUploader';
import ObjectCard from './components/ObjectCard';
import Spinner from './components/Spinner';
import DebugModal from './components/DebugModal';
import TouchGhost from './components/TouchGhost';
import ProductSelector from './components/ProductSelector';
import AddProductModal from './components/AddProductModal';
import AddProductUrlModal from './components/AddProductUrlModal';

// Pre-load a transparent image to use for hiding the default drag ghost.
// This prevents a race condition on the first drag.
const transparentDragImage = new Image();
transparentDragImage.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

// Helper to convert a data URL string to a File object
const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");

    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while(n--){
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, {type:mime});
}

const loadingMessages = [
    "Analyzing your product...",
    "Surveying the scene...",
    "Describing placement location with AI...",
    "Crafting the perfect composition prompt...",
    "Generating photorealistic options...",
    "Assembling the final scene..."
];

// You can add your own preset products here.
// Both local paths (e.g., '/assets/image.jpeg') and full external URLs are supported.
const defaultProducts: Product[] = [
  {
    id: 101,
    name: 'Form Console',
    // This is an example of an external URL.
    imageUrl: 'https://optim.tildacdn.com/tild3439-6666-4261-b663-393462356437/-/format/webp/5273939004917674182.jpg.webp',
  },
  {
    id: 102,
    name: 'Dream Console',
    // This is another external URL.
    imageUrl: 'https://optim.tildacdn.com/tild3866-6463-4366-b639-363665376134/-/format/webp/SON_2.jpg.webp',
  },
  {
    id: 103,
    name: 'Floor Lamp',
    // This is an example of a local asset.
    // To use your own, place an image in a public 'assets' folder and update the path.
    imageUrl: '/assets/object.jpeg',
  },
  {
    id: 104,
    name: 'Cloud Sofa',
    // Here is another example of using a full external URL from a different source.
    imageUrl: 'https://images.pexels.com/photos/1866149/pexels-photo-1866149.jpeg?auto=compress&cs=tinysrgb&w=600',
  },
];


const App: React.FC = () => {
  const [step, setStep] = useState<'UPLOAD_SCENE' | 'SELECT_PRODUCT' | 'PLACE_PRODUCT' | 'RESULT'>('UPLOAD_SCENE');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productImageFile, setProductImageFile] = useState<File | null>(null);
  const [sceneImage, setSceneImage] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMessageIndex, setLoadingMessageIndex] = useState(0);
  const [persistedOrbPosition, setPersistedOrbPosition] = useState<{x: number, y: number} | null>(null);
  const [debugImageUrl, setDebugImageUrl] = useState<string | null>(null);
  const [debugPrompt, setDebugPrompt] = useState<string | null>(null);
  const [isDebugModalOpen, setIsDebugModalOpen] = useState(false);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isAddProductUrlModalOpen, setIsAddProductUrlModalOpen] = useState(false);
  const [userPrompt, setUserPrompt] = useState<string>('');


  // State for touch drag & drop
  const [isTouchDragging, setIsTouchDragging] = useState<boolean>(false);
  const [touchGhostPosition, setTouchGhostPosition] = useState<{x: number, y: number} | null>(null);
  const [isHoveringDropZone, setIsHoveringDropZone] = useState<boolean>(false);
  const [touchOrbPosition, setTouchOrbPosition] = useState<{x: number, y: number} | null>(null);
  const sceneImgRef = useRef<HTMLImageElement>(null);
  
  const sceneImageUrl = sceneImage ? URL.createObjectURL(sceneImage) : null;
  const productImageUrl = selectedProduct ? selectedProduct.imageUrl : null;

  const handleSceneUpload = useCallback((file: File) => {
    setSceneImage(file);
    setStep('SELECT_PRODUCT');
  }, []);

  const handleProductSelect = useCallback((product: Product) => {
    fetch(product.imageUrl)
      .then(res => res.blob())
      .then(blob => {
        const file = new File([blob], product.name, { type: blob.type });
        setProductImageFile(file);
        setSelectedProduct(product);
        setStep('PLACE_PRODUCT');
      }).catch(err => {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(`Could not load the product image. Details: ${errorMessage}`);
        console.error(err);
      });
  }, []);

  const handleCustomProductUpload = useCallback((file: File) => {
    setError(null);
    try {
        const imageUrl = URL.createObjectURL(file);
        const product: Product = {
            id: Date.now(),
            name: file.name,
            imageUrl: imageUrl,
        };
        setProductImageFile(file);
        setSelectedProduct(product);
        setStep('PLACE_PRODUCT');
        setIsAddProductModalOpen(false);
    } catch(err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`Could not load the product image. Details: ${errorMessage}`);
      console.error(err);
    }
  }, []);

  const handleAddProductFromUrl = useCallback(async (url: string) => {
    setError(null);
    try {
        // Using a CORS proxy for web-based fetches to avoid CORS issues.
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch image. Server responded with status: ${response.status}`);
        }
        const blob = await response.blob();

        let filename = 'product-from-web.jpg';
        try {
            const urlPath = new URL(url).pathname;
            const segments = urlPath.split('/');
            if (segments.length > 0 && segments[segments.length - 1]) {
                filename = segments[segments.length - 1];
            }
        } catch (e) {
            console.warn("Could not parse filename from URL, using default.");
        }

        const file = new File([blob], filename, { type: blob.type });

        const imageUrl = URL.createObjectURL(file);
        const product: Product = {
            id: Date.now(),
            name: file.name,
            imageUrl: imageUrl,
        };
        setProductImageFile(file);
        setSelectedProduct(product);
        setStep('PLACE_PRODUCT');
        setIsAddProductUrlModalOpen(false);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown network error occurred.';
        console.error(err);
        // Re-throw the error so the modal can catch it and display it to the user.
        throw new Error(`Could not load product from URL. Details: ${errorMessage}`);
    }
  }, []);

  const handleProductDrop = useCallback(async (position: {x: number, y: number}, relativePosition: { xPercent: number; yPercent: number; }) => {
    if (!productImageFile || !sceneImage || !selectedProduct) {
      setError('An unexpected error occurred. Please try again.');
      return;
    }
    setPersistedOrbPosition(position);
    setIsLoading(true);
    setError(null);
    try {
      const { finalImageUrl, debugImageUrl, finalPrompt } = await generateCompositeImage(
        productImageFile, 
        selectedProduct.name,
        sceneImage,
        sceneImage.name,
        relativePosition,
        userPrompt
      );
      setDebugImageUrl(debugImageUrl);
      setDebugPrompt(finalPrompt);
      const newSceneFile = dataURLtoFile(finalImageUrl, `generated-scene-${Date.now()}.jpeg`);
      setSceneImage(newSceneFile);
      setStep('RESULT');

    } catch (err)
 {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`Failed to generate the image. ${errorMessage}`);
      console.error(err);
    } finally {
      setIsLoading(false);
      setPersistedOrbPosition(null);
    }
  }, [productImageFile, sceneImage, selectedProduct, userPrompt]);

  const handleAiPlacement = useCallback(async () => {
    if (!productImageFile || !sceneImage || !selectedProduct) {
      setError('An unexpected error occurred. Please try again.');
      return;
    }
    setPersistedOrbPosition(null); // No orb for AI placement
    setIsLoading(true);
    setError(null);
    try {
      // Pass null for the position to let the AI decide
      const { finalImageUrl, debugImageUrl, finalPrompt } = await generateCompositeImage(
        productImageFile,
        selectedProduct.name,
        sceneImage,
        sceneImage.name,
        null,
        userPrompt
      );
      setDebugImageUrl(debugImageUrl);
      setDebugPrompt(finalPrompt);
      const newSceneFile = dataURLtoFile(finalImageUrl, `generated-scene-${Date.now()}.jpeg`);
      setSceneImage(newSceneFile);
      setStep('RESULT');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`Failed to generate the image. ${errorMessage}`);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [productImageFile, sceneImage, selectedProduct, userPrompt]);


  const handleReset = useCallback(() => {
    // Let useEffect handle URL revocation
    setSelectedProduct(null);
    setProductImageFile(null);
    setSceneImage(null);
    setError(null);
    setIsLoading(false);
    setPersistedOrbPosition(null);
    setDebugImageUrl(null);
    setDebugPrompt(null);
    setUserPrompt('');
    setStep('UPLOAD_SCENE');
  }, []);

  const handleDownload = useCallback(() => {
    if (sceneImageUrl) {
      const a = document.createElement('a');
      a.href = sceneImageUrl;
      a.download = `home-canvas-result-${Date.now()}.jpeg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }, [sceneImageUrl]);

  useEffect(() => {
    // Clean up the scene's object URL when the component unmounts or the URL changes
    return () => {
        if (sceneImageUrl) URL.revokeObjectURL(sceneImageUrl);
    };
  }, [sceneImageUrl]);
  
  useEffect(() => {
    // Clean up the product's object URL when the component unmounts or the URL changes
    return () => {
        if (productImageUrl && productImageUrl.startsWith('blob:')) {
            URL.revokeObjectURL(productImageUrl);
        }
    };
  }, [productImageUrl]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (isLoading) {
        setLoadingMessageIndex(0); // Reset on start
        interval = setInterval(() => {
            setLoadingMessageIndex(prevIndex => (prevIndex + 1) % loadingMessages.length);
        }, 3000);
    }
    return () => {
        if (interval) clearInterval(interval);
    };
  }, [isLoading]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!selectedProduct) return;
    // Prevent page scroll
    e.preventDefault();
    setIsTouchDragging(true);
    const touch = e.touches[0];
    setTouchGhostPosition({ x: touch.clientX, y: touch.clientY });
  };

  useEffect(() => {
    const handleTouchMove = (e: TouchEvent) => {
      if (!isTouchDragging) return;
      const touch = e.touches[0];
      setTouchGhostPosition({ x: touch.clientX, y: touch.clientY });
      
      const elementUnderTouch = document.elementFromPoint(touch.clientX, touch.clientY);
      const dropZone = elementUnderTouch?.closest<HTMLDivElement>('[data-dropzone-id="scene-uploader"]');

      if (dropZone) {
          const rect = dropZone.getBoundingClientRect();
          setTouchOrbPosition({ x: touch.clientX - rect.left, y: touch.clientY - rect.top });
          setIsHoveringDropZone(true);
      } else {
          setIsHoveringDropZone(false);
          setTouchOrbPosition(null);
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!isTouchDragging) return;
      
      const touch = e.changedTouches[0];
      const elementUnderTouch = document.elementFromPoint(touch.clientX, touch.clientY);
      const dropZone = elementUnderTouch?.closest<HTMLDivElement>('[data-dropzone-id="scene-uploader"]');

      if (dropZone && sceneImgRef.current) {
          const img = sceneImgRef.current;
          const containerRect = dropZone.getBoundingClientRect();
          const { naturalWidth, naturalHeight } = img;
          const { width: containerWidth, height: containerHeight } = containerRect;

          const imageAspectRatio = naturalWidth / naturalHeight;
          const containerAspectRatio = containerWidth / containerHeight;

          let renderedWidth, renderedHeight;
          if (imageAspectRatio > containerAspectRatio) {
              renderedWidth = containerWidth;
              renderedHeight = containerWidth / imageAspectRatio;
          } else {
              renderedHeight = containerHeight;
              renderedWidth = containerHeight * imageAspectRatio;
          }
          
          const offsetX = (containerWidth - renderedWidth) / 2;
          const offsetY = (containerHeight - renderedHeight) / 2;

          const dropX = touch.clientX - containerRect.left;
          const dropY = touch.clientY - containerRect.top;

          const imageX = dropX - offsetX;
          const imageY = dropY - offsetY;
          
          if (!(imageX < 0 || imageX > renderedWidth || imageY < 0 || imageY > renderedHeight)) {
            const xPercent = (imageX / renderedWidth) * 100;
            const yPercent = (imageY / renderedHeight) * 100;
            
            handleProductDrop({ x: dropX, y: dropY }, { xPercent, yPercent });
          }
      }

      setIsTouchDragging(false);
      setTouchGhostPosition(null);
      setIsHoveringDropZone(false);
      setTouchOrbPosition(null);
    };

    if (isTouchDragging) {
      document.body.style.overflow = 'hidden'; // Prevent scrolling
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleTouchEnd, { passive: false });
    }

    return () => {
      document.body.style.overflow = 'auto';
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isTouchDragging, handleProductDrop]);

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="animate-fade-in w-full max-w-7xl mx-auto text-center mt-10 min-h-[8rem] flex flex-col justify-center items-center">
           <Spinner />
           <p className="text-xl mt-4 text-zinc-600 transition-opacity duration-500">{loadingMessages[loadingMessageIndex]}</p>
        </div>
      );
    }
    
    if (error) {
       return (
           <div className="text-center animate-fade-in bg-red-50 border border-red-200 p-8 rounded-lg max-w-2xl mx-auto">
            <h2 className="text-3xl font-extrabold mb-4 text-red-800">An Error Occurred</h2>
            <p className="text-lg text-red-700 mb-6">{error}</p>
            <button
                onClick={handleReset}
                className="bg-red-600 hover:bg-red-700 text-white font-bold py-3 px-8 rounded-lg text-lg transition-colors"
              >
                Try Again
            </button>
          </div>
        );
    }

    switch (step) {
      case 'UPLOAD_SCENE':
        return (
          <div className="w-full max-w-2xl mx-auto animate-fade-in">
            <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Step 1: Upload a photo of your room</h2>
            <ImageUploader 
              id="scene-uploader"
              onFileSelect={handleSceneUpload}
              imageUrl={null}
            />
          </div>
        );
      
      case 'SELECT_PRODUCT':
        return (
          <div className="w-full max-w-6xl mx-auto animate-fade-in">
             <h2 className="text-2xl font-extrabold text-center mb-5 text-zinc-800">Step 2: Choose a product to add</h2>
             <ProductSelector
              products={defaultProducts}
              onSelect={handleProductSelect}
              onAddOwnProductClick={() => setIsAddProductModalOpen(true)}
              onAddFromUrlClick={() => setIsAddProductUrlModalOpen(true)}
            />
          </div>
        );

      case 'PLACE_PRODUCT':
        return (
          <div className="w-full max-w-7xl mx-auto animate-fade-in">
            <div className="text-center mb-10">
                <h2 className="text-2xl font-extrabold text-zinc-800">Step 3: Place the product in your scene</h2>
                <p className="text-zinc-500 mt-2">Drag the product onto a location in the scene, or click where you want it.</p>
                <div className="mt-6">
                    <button
                        onClick={handleAiPlacement}
                        className="bg-purple-600 hover:bg-purple-700 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors shadow-md hover:shadow-lg transform hover:-translate-y-0.5"
                    >
                        ✨ Let AI Decide Placement
                    </button>
                </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
              <div className="md:col-span-1 flex flex-col items-center">
                <div 
                    draggable="true" 
                    onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setDragImage(transparentDragImage, 0, 0);
                    }}
                    onTouchStart={handleTouchStart}
                    className="cursor-move w-full max-w-xs"
                >
                    <ObjectCard product={selectedProduct!} isSelected={true} />
                </div>
                <div className="w-full max-w-xs mt-6">
                  <label htmlFor="user-prompt" className="block text-sm font-medium text-zinc-700 mb-2">
                    Optional: Add specific requests (e.g., "place it to the left of the window")
                  </label>
                  <textarea
                    id="user-prompt"
                    rows={4}
                    maxLength={500}
                    value={userPrompt}
                    onChange={(e) => setUserPrompt(e.target.value)}
                    className="w-full p-3 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow text-sm"
                    placeholder="Tell the AI what you want..."
                  />
                  <p className="text-right text-xs text-zinc-500 mt-1">{userPrompt.length} / 500</p>
                </div>
              </div>
              <div className="md:col-span-2 flex flex-col">
                  <ImageUploader 
                      ref={sceneImgRef}
                      id="scene-uploader" 
                      onFileSelect={() => {}} // No re-uploading here
                      imageUrl={sceneImageUrl}
                      isDropZone={!!sceneImage}
                      onProductDrop={handleProductDrop}
                      persistedOrbPosition={persistedOrbPosition}
                      showDebugButton={!!debugImageUrl}
                      onDebugClick={() => setIsDebugModalOpen(true)}
                      isTouchHovering={isHoveringDropZone}
                      touchOrbPosition={touchOrbPosition}
                  />
              </div>
            </div>
          </div>
        );

      case 'RESULT':
        return (
          <div className="w-full max-w-4xl mx-auto text-center animate-fade-in">
            <h2 className="text-3xl font-extrabold mb-4 text-zinc-800">Success! Here is your new scene.</h2>
             <div className="rounded-lg overflow-hidden shadow-2xl mb-6 border border-zinc-200">
                <img src={sceneImageUrl} alt="Generated scene with new product" className="w-full h-full object-contain bg-zinc-100" />
            </div>
            <div className="flex flex-wrap justify-center items-center gap-4">
                <button
                    onClick={handleDownload}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors"
                >
                    Download Image
                </button>
                <button
                    onClick={handleReset}
                    className="bg-zinc-700 hover:bg-zinc-800 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors"
                >
                    Start Over
                </button>
                {debugImageUrl && (
                    <button
                        onClick={() => setIsDebugModalOpen(true)}
                        className="text-sm text-zinc-500 hover:text-zinc-800 font-semibold"
                    >
                       View Debug Info
                    </button>
                )}
            </div>
          </div>
        );

      default:
        return null;
    }
  };
  
  return (
    <div className="min-h-screen bg-white text-zinc-800 flex items-center justify-center p-4 md:p-8">
      <TouchGhost 
        imageUrl={isTouchDragging ? productImageUrl : null} 
        position={touchGhostPosition}
      />
      <div className="flex flex-col items-center gap-8 w-full">
        <Header />
        <main className="w-full">
          {renderContent()}
        </main>
      </div>
      <DebugModal 
        isOpen={isDebugModalOpen} 
        onClose={() => setIsDebugModalOpen(false)}
        imageUrl={debugImageUrl}
        prompt={debugPrompt}
      />
      <AddProductModal
        isOpen={isAddProductModalOpen}
        onClose={() => setIsAddProductModalOpen(false)}
        onFileSelect={handleCustomProductUpload}
      />
      <AddProductUrlModal
        isOpen={isAddProductUrlModalOpen}
        onClose={() => setIsAddProductUrlModalOpen(false)}
        onAddProduct={handleAddProductFromUrl}
      />
    </div>
  );
};

export default App;