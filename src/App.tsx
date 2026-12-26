import { useEffect, useState } from 'react'
import { api, type Pet } from './api/client'
import styles from './App.module.css'

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; pets: Pet[] }

type PetWithId = Pet & { id: number }

function hasId(pet: Pet): pet is PetWithId {
  return pet.id !== undefined
}

function App() {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [buyingId, setBuyingId] = useState<number>()
  const [purchasedIds, setPurchasedIds] = useState<Set<number>>(new Set())
  const [failedId, setFailedId] = useState<number>()

  useEffect(() => {
    const controller = new AbortController()

    async function loadPets() {
      try {
        const { data, response } = await api.GET('/pet/findByStatus', {
          params: { query: { status: 'available' } },
          signal: controller.signal,
        })

        if (!response.ok || !data) {
          setState({ status: 'error' })
        } else {
          setState({ status: 'ready', pets: data })
        }
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' })
      }
    }

    loadPets()
    return () => controller.abort()
  }, [])

  async function buy(petId: number) {
    setBuyingId(petId)
    setFailedId(undefined)

    try {
      const { response } = await api.POST('/store/order', {
        body: {
          petId,
          quantity: 1,
          shipDate: new Date().toISOString(),
          status: 'placed',
          complete: false,
        },
      })

      if (!response.ok) {
        setFailedId(petId)
      } else {
        setPurchasedIds((ids) => new Set(ids).add(petId))
      }
    } catch {
      setFailedId(petId)
    } finally {
      setBuyingId(undefined)
    }
  }

  return (
    <main className={styles.appContainer}>
      <header className={styles.header}>
        <h1>Tienda de mascotas</h1>
        <p>Encuentra a tu nuevo compañero entre las mascotas disponibles.</p>
      </header>

      {state.status === 'loading' && <p className={styles.message}>Cargando mascotas…</p>}

      {state.status === 'error' && (
        <p className={styles.message}>No pudimos cargar las mascotas. Intenta de nuevo más tarde.</p>
      )}

      {state.status === 'ready' && state.pets.length === 0 && (
        <p className={styles.message}>No hay mascotas disponibles por ahora.</p>
      )}

      {state.status === 'ready' && state.pets.length > 0 && (
        <ul className={styles.petGrid}>
          {state.pets.filter(hasId).map((pet) => (
            <li key={pet.id} className={styles.petCard}>
              <img className={styles.petPhoto} src={pet.photoUrls[0]} alt={pet.name} />
              <h2 className={styles.petName}>{pet.name}</h2>
              {pet.category?.name && <p className={styles.petCategory}>{pet.category.name}</p>}
              {pet.tags && pet.tags.length > 0 && (
                <ul className={styles.petTags}>
                  {pet.tags.map((tag, index) => (
                    <li key={tag.id ?? index} className={styles.petTag}>
                      {tag.name}
                    </li>
                  ))}
                </ul>
              )}

              {purchasedIds.has(pet.id) ? (
                <p className={styles.purchased}>¡Es tuya! Pedido registrado.</p>
              ) : (
                <button
                  type="button"
                  className={styles.buttonPrimary}
                  disabled={buyingId !== undefined}
                  onClick={() => buy(pet.id)}
                >
                  {buyingId === pet.id ? 'Comprando…' : 'Comprar'}
                </button>
              )}
              {failedId === pet.id && (
                <p className={styles.purchaseError}>No se pudo completar la compra.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

export default App
