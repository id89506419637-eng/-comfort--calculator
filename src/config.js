// Режим бэкенда: 'vercel' (Supabase + Vercel Functions, текущий прод)
// или 'php' (обычный хостинг: api/*.php + prices.json, без Supabase).
// PHP-сборка: VITE_API_MODE=php vite build --base=./ --outDir migration/upload
export const API_MODE = import.meta.env.VITE_API_MODE || 'vercel';
export const IS_PHP = API_MODE === 'php';
