import { siFacebook, siInstagram, siX, type SimpleIcon } from 'simple-icons'

// The Memes for Laughs social media pages, shown in the footer.
// The public website's footer has the same links (memecreator: meme.site.social in application.yml).
/**
 * Pages of the public website (rendered by memecreator, outside /app/), in the app's language. Their addresses must
 * match memecreator's SitePage.
 */
export const PUBLIC_PAGES = {
  en: { home: '/', about: '/about', how: '/how-it-works', faq: '/faq' },
  it: { home: '/it/', about: '/it/chi-siamo', how: '/it/come-funziona', faq: '/it/faq' },
} as const

export const SOCIAL: { name: string; url: string; icon: SimpleIcon }[] = [
  { name: 'Facebook', url: 'https://www.facebook.com/share/1FJS8v8pLp/', icon: siFacebook },
  { name: 'X', url: 'https://x.com/memes4laughs_en', icon: siX },
  { name: 'Instagram', url: 'https://www.instagram.com/memesforlaughs.en/', icon: siInstagram },
]
