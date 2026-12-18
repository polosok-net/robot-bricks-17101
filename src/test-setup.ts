import 'fake-indexeddb/auto'

// jsdom has no media queries: a big screen unless a test says otherwise.
if (typeof window !== 'undefined' && !window.matchMedia)
  window.matchMedia = (query: string) =>
    Object.assign(new EventTarget(), { matches: false, media: query }) as MediaQueryList
