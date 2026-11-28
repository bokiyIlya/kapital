declare global {
  interface Window {
    go?: {
      main?: {
        Desktop?: {
          CheckForUpdate(): Promise<string>;
          SaveExport(name: string, contents: string): Promise<void>;
        };
      };
    };
  }
}

export const isDesktop = import.meta.env.MODE === "desktop";
