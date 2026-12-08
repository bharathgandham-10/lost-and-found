"use client";

declare global {
  interface Window {
    google?: {
      maps?: {
        Map: new (
          el: HTMLElement,
          opts: Record<string, unknown>
        ) => {
          panTo: (pos: { lat: number; lng: number }) => void;
          addListener: (
            event: string,
            cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void
          ) => void;
        };
        Marker: new (opts: Record<string, unknown>) => {
          setPosition: (pos: { lat: number; lng: number }) => void;
          addListener: (event: string, cb: () => void) => void;
          getPosition: () => { lat: () => number; lng: () => number } | null;
        };
        Circle: new (opts: Record<string, unknown>) => {
          setCenter: (pos: { lat: number; lng: number }) => void;
          setRadius: (r: number) => void;
        };
        places?: {
          Autocomplete: new (
            input: HTMLInputElement,
            opts?: Record<string, unknown>
          ) => {
            addListener: (event: string, cb: () => void) => void;
            getPlace: () => {
              place_id?: string;
              formatted_address?: string;
              name?: string;
              geometry?: {
                location?: { lat: () => number; lng: () => number };
              };
            };
          };
        };
      };
    };
  }
}

let loaderPromise: Promise<typeof window.google | null> | null = null;

export function isGoogleMapsBrowserConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
}

export function loadGoogleMapsBrowser(): Promise<typeof window.google | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!apiKey) return Promise.resolve(null);

  if (window.google?.maps) {
    return Promise.resolve(window.google);
  }

  if (!loaderPromise) {
    loaderPromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        apiKey
      )}&libraries=places`;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.google ?? null);
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
    });
  }

  return loaderPromise;
}
