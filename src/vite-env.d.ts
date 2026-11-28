/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MONACO_VERSION: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface SVGElement extends Element {
  beginElement(): SVGElement;
}
