import { contactSurface, contacts, setContactSurface, type SurfaceID } from './physics'
import './surfaces.css'

type Material = { id: SurfaceID; name: string; description: string }

export const surfaces: Material[] = [
  { id: 'fabric', name: 'Forest linen', description: 'Deep green weave with a soft grip' },
  { id: 'white', name: 'Whiteboard', description: 'Smooth enamel for dry-erase markers' },
  { id: 'chalk', name: 'Chalkboard', description: 'Worn slate with a fine chalk grain' },
  { id: 'wood', name: 'Wooden board', description: 'Oiled walnut or a lighter oak finish' },
  {
    id: 'paper',
    name: 'Paper canvas',
    description: 'Warm, textured paper for writing and sketching',
  },
  {
    id: 'glass',
    name: 'Glass board',
    description: 'Smoked glass with a polished, low-friction face',
  },
  { id: 'notebook', name: 'Notebook', description: 'Wire-bound pages with a custom cover' },
  { id: 'cork', name: 'Natural cork', description: 'Soft bark with a firm hold for pins' },
  { id: 'blueprint', name: 'Drafting mat', description: 'A measured grid on midnight blue vinyl' },
]

export function applySurface(id: string) {
  const known = Object.hasOwn(contacts, id) ? (id as SurfaceID) : 'fabric'
  setContactSurface(known)
  document.documentElement.dataset.surface = known
}

export function currentSurface(): SurfaceID {
  return contactSurface
}
