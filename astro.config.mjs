import { defineConfig } from 'astro/config'
export default defineConfig({
  redirects: {'/assistant':'/','/main':'/', '/Login':'/account/', '/Signup':'/account/'},
  vite: { optimizeDeps: { exclude: ['@huggingface/transformers'] } }
})
