import { useLocal } from './route'
import { site, type Neighbour } from './site'
/** the house the resident marked as theirs (an OpenStreetMap footprint id), kept on the device */
export function useHome(): [Neighbour | null, (id: string | null) => void] {
  const [id, setId] = useLocal<string | null>('haradar.home', null)
  return [id ? site.neighbours.find(n => n.id === id) ?? null : null, setId]
}
