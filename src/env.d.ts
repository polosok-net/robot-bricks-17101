declare const __APP_VERSION__: string
/** The star and the coffee, or null: see src/ui/links.ts. */
declare const __LINKS__: import('./ui/links').Links | null

/** Only what src/ui/start/build.tsx uses; the package has no types of its own. */
declare module 'jsdom' {
  export class JSDOM {
    readonly window: { readonly document: Document }
  }
}
