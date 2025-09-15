/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import React, { useState } from 'react';

interface AddProductUrlModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddProduct: (url: string) => Promise<void>;
}

const CloseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
);

const SpinnerIcon = () => (
    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);

const AddProductUrlModal: React.FC<AddProductUrlModalProps> = ({ isOpen, onClose, onAddProduct }) => {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) {
    return null;
  }

  const handleModalContentClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const handleSubmit = async () => {
    if (!url || isLoading) return;
    
    // Basic URL validation
    try {
        new URL(url);
    } catch (_) {
        setError("Please enter a valid URL.");
        return;
    }

    setIsLoading(true);
    setError(null);
    try {
      await onAddProduct(url);
      // Parent component handles closing the modal on success
      setUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    if (isLoading) return;
    setError(null);
    setUrl('');
    onClose();
  }

  return (
    <div 
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4 animate-fade-in"
      onClick={handleClose}
      aria-modal="true"
      role="dialog"
    >
      <div 
        className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6 md:p-8 relative transform transition-all"
        onClick={handleModalContentClick}
        role="document"
      >
        <button 
          onClick={handleClose}
          className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-800 transition-colors disabled:opacity-50"
          aria-label="Close modal"
          disabled={isLoading}
        >
          <CloseIcon />
        </button>
        <div className="text-center mb-6">
          <h2 className="text-2xl font-extrabold text-zinc-800">Add Product from Web URL</h2>
          <p className="text-zinc-500 mt-2">Paste a direct link to a product image.</p>
        </div>
        <div className="space-y-4">
            <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://example.com/product.jpg"
                className="w-full px-4 py-3 border border-zinc-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-shadow"
                aria-label="Product image URL"
                disabled={isLoading}
            />
            <button
                onClick={handleSubmit}
                disabled={!url || isLoading}
                className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white font-bold py-3 px-6 rounded-lg text-lg transition-colors flex items-center justify-center"
            >
                {isLoading ? <SpinnerIcon /> : 'Add Product'}
            </button>
            {error && (
                <p className="text-red-600 text-sm text-center mt-2">{error}</p>
            )}
        </div>
      </div>
    </div>
  );
};

export default AddProductUrlModal;
