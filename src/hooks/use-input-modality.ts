import { useEffect, useState } from 'react';
import type { InputModality } from '@/domain/spec01';
import { getRuntimePlatform } from '@/services/spec01-client';

const COMPACT_BREAKPOINT_PX = 960;

export interface ModalityState {
  readonly modality: InputModality;
  readonly isCompactViewport: boolean;
}

export function useInputModality(): ModalityState {
  const [platform, setPlatform] = useState<'windows' | 'android'>('windows');
  const [isCoarsePointer, setIsCoarsePointer] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(pointer: coarse)').matches;
  });
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return window.innerWidth < COMPACT_BREAKPOINT_PX;
  });

  useEffect(() => {
    let isMounted = true;
    getRuntimePlatform()
      .then((detected) => {
        if (isMounted) {
          setPlatform(detected);
        }
      })
      .catch(() => undefined);

    const handleResize = () => {
      setIsCompactViewport(window.innerWidth < COMPACT_BREAKPOINT_PX);
    };

    window.addEventListener('resize', handleResize);

    if (typeof window.matchMedia === 'function') {
      const pointerMedia = window.matchMedia('(pointer: coarse)');
      const handlePointerChange = (event: MediaQueryListEvent) => {
        setIsCoarsePointer(event.matches);
      };
      pointerMedia.addEventListener('change', handlePointerChange);
      return () => {
        isMounted = false;
        window.removeEventListener('resize', handleResize);
        pointerMedia.removeEventListener('change', handlePointerChange);
      };
    }

    return () => {
      isMounted = false;
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const modality: InputModality =
    platform === 'android' || isCoarsePointer ? 'touch' : 'pointer';

  return { modality, isCompactViewport };
}
