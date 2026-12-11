/// <reference types="vite/client" />
declare module "*.css";
declare const __APP_VERSION__: string;
interface UpdateInfo { current: string; latest?: string; notes?: string; page?: string; available: boolean; url?: string; packaged?: boolean; manual?: boolean; reason?: string }
interface Window { kurtUpdate?: {check(): Promise<UpdateInfo>; install(url: string): Promise<boolean>; onProgress?(cb: (msg: string) => void): void} }
interface Window { kurtMeta?: {fetch(url: string): Promise<string>} }
