import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { createAppRouter } from './router'
import './style.css'

const app = createApp(App)
const store = createPinia()
app.use(store)
app.use(createAppRouter(store))
app.mount('#app')
