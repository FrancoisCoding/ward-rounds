import { useEffect, useState } from 'react';

/** Match the application drawer breakpoint without registering interaction shortcuts. */
export function useIsMobile() {
  const [isMobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 1023px)');
    const handleChange = () => setMobile(media.matches);
    handleChange();
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);
  return isMobile;
}
