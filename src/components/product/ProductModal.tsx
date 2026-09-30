'use client';

import { useEffect, useRef, useState } from 'react';
import type { Product } from '@/types/cardapio';
import { Foto } from './Foto';
import { Stepper } from '@/components/ui/Stepper';
import { brl } from '@/lib/format';
import { deveRecolherFoto } from '@/lib/modal';
import { useCart } from '@/components/cart/CartProvider';
import { montarLinha } from '@/lib/pricing';

interface ProductModalProps {
  product: Product;
  isOpen: boolean;
  onClose: () => void;
  triggerRef?: React.RefObject<HTMLElement | null>;
}

export function ProductModal({ product, isOpen, onClose, triggerRef }: ProductModalProps) {
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [fotoRecolhida, setFotoRecolhida] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const cart = useCart();

  useEffect(() => {
    if (!isOpen) {
      document.body.style.overflow = 'auto';
      if (triggerRef?.current) {
        triggerRef.current.focus();
      }
      return;
    }

    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }

      if (e.key === 'Tab') {
        const focusableElements = dialogRef.current?.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (!focusableElements || focusableElements.length === 0) return;

        const focusableArray = Array.from(focusableElements);
        const currentFocus = document.activeElement;
        const currentIndex = focusableArray.indexOf(currentFocus as Element);

        if (e.shiftKey) {
          if (currentIndex === 0) {
            e.preventDefault();
            (focusableArray[focusableArray.length - 1] as HTMLElement).focus();
          }
        } else {
          if (currentIndex === focusableArray.length - 1) {
            e.preventDefault();
            (focusableArray[0] as HTMLElement).focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    const handleScroll = () => {
      if (!contentRef.current) return;
      const scrollY = contentRef.current.scrollTop;
      const novaRecolhida = deveRecolherFoto(scrollY, fotoRecolhida);
      setFotoRecolhida(novaRecolhida);
    };

    const handleMouseDown = (e: React.MouseEvent) => {
      if (e.target === dialogRef.current) {
        onClose();
      }
    };

    contentRef.current?.addEventListener('scroll', handleScroll);

    setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 0);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      contentRef.current?.removeEventListener('scroll', handleScroll);
      document.body.style.overflow = 'auto';
    };
  }, [isOpen, onClose, triggerRef, fotoRecolhida]);

  const handleAddToCart = () => {
    const linha = montarLinha(product, {}, qty, note);
    cart.adicionar(linha);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
      className="fixed inset-0 bg-black/30 z-50 flex items-end"
      onMouseDown={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="bg-white w-full max-h-[90vh] rounded-t-lg flex flex-col sheet-in">
        <div className="flex-1 overflow-y-auto" ref={contentRef}>
          {!fotoRecolhida && (
            <div className="w-full aspect-square bg-gray-100">
              <Foto item={product} />
            </div>
          )}

          <div className="px-4 pt-4">
            <h2 className="text-xl font-bold">{product.title}</h2>
            {product.description && (
              <p className="text-sm text-gray-600 mt-2">{product.description}</p>
            )}
            <div className="mt-4 text-lg font-bold text-orange-600">
              {brl(product.basePrice)}
            </div>
          </div>

          <div className="px-4 py-4 space-y-4">
            <div>
              <label htmlFor="obs" className="block text-sm font-medium mb-2">
                Observação
              </label>
              <textarea
                id="obs"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Escreva aqui"
                className="w-full border border-gray-300 rounded p-2 text-sm resize-none h-20"
              />
              <p className="text-xs text-gray-500 mt-1">
                Sem cebola, borda fina, ponto da massa…
              </p>
            </div>
          </div>

          <div className="h-16 bg-gradient-to-t from-white via-white to-transparent pointer-events-none" />
        </div>

        <div className="border-t border-gray-200 p-4 space-y-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <Stepper value={qty} onChange={setQty} min={1} max={100} />
            <button
              onClick={handleAddToCart}
              className="flex-1 ml-4 bg-orange-600 text-white py-2 rounded font-bold hover:bg-orange-700"
            >
              Adicionar — {brl(product.basePrice * qty)}
            </button>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            className="w-full text-gray-600 py-2 text-sm font-medium"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
