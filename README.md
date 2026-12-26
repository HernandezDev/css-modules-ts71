# Content mappers en TypeScript 7.1: CSS Modules y OpenAPI

**TypeScript ahora entiende archivos que no son TypeScript.**

Este repo muestra **content mappers**, la gran novedad de TypeScript 7.1, con dos ejemplos en una app de React y Vite:

1. **CSS Modules**: las clases de un archivo `.module.css` tipadas en TypeScript.
2. **OpenAPI**: una especificación de API importada como módulo, sin generar código.

![Hover sobre el tipo Pet importado desde petstore.openapi.jsonc](docs/pet.png)

## Qué son los content mappers

Durante años, `tsc` solo entendió archivos `.ts`, `.js` y `.json`. Para todo lo demás (componentes de Vue o Svelte, CSS, especificaciones de API) el ecosistema dependía de soluciones externas:

- **Generar archivos `.d.ts`** con un proceso aparte, que había que volver a correr y mantener sincronizado.
- **Plugins del editor**, que mostraban errores en VS Code pero no en `tsc` ni en CI.
- **Compiladores que envolvían a TypeScript**, como `vue-tsc` o `svelte-check`.

Un content mapper es un paquete que le enseña a TypeScript a leer otro formato de archivo. Cada mapper traduce al vuelo un formato de archivo a tipos, y TypeScript los usa como si ese archivo fuera un módulo más. Los errores, el autocompletado y la navegación del editor apuntan al archivo original. Se registra en el `tsconfig.json` y no genera archivos en el disco.

Ya hay mappers para Vue, Svelte, Astro, MDX, CSS Modules y OpenAPI, entre otros. Este repo usa dos:

- [`css-modules-content-mapper`](https://github.com/remcohaszing/css-modules-content-mapper), de Remco Haszing.
- [`inspex`](https://github.com/chenxin-yan/inspex), de Chenxin Yan.

Los dos se registran juntos en `tsconfig.app.json`, el tsconfig que Vite usa para `src`:

```json
"contentMappers": [
  {
    "package": "css-modules-content-mapper",
    "options": { "localsConvention": "camelCaseOnly" }
  },
  { "package": "inspex" }
]
```

## Ejemplo 1: CSS Modules

![Hover sobre styles.buttonPrimary mostrando la regla CSS](docs/hover.png)

### Qué resuelve

Antes, Vite declaraba los `*.module.css` de forma genérica: cualquier propiedad era válida. Si escribías `styles.buttonPrimay` (mal escrito), el código compilaba sin errores y el botón terminaba sin estilos.

Con el mapper, TypeScript sabe exactamente qué clases existen en `App.module.css`:

```
src/App.tsx(106,37): error TS2551: Property 'buttonPrimay' does not exist on type
'{ readonly appContainer: string; readonly header: string; readonly message: string;
... 7 more ...; readonly buttonSecondary: string; }'. Did you mean 'buttonPrimary'?
```

El error aparece en el editor y también en el build.

### CSS en kebab-case, TypeScript en camelCase

`src/App.module.css` es CSS estándar, con anidamiento nativo y `composes` de CSS Modules:

```css
.button-primary {
  composes: button;
  background: var(--accent);
  color: #fff;

  &:hover:not(:disabled) {
    box-shadow: var(--shadow);
  }
}
```

Desde TypeScript se usa en camelCase:

```tsx
import styles from './App.module.css'

<button type="button" className={styles.buttonPrimary}>
  Comprar
</button>
```

Como `.button-primary` usa `composes: button`, `styles.buttonPrimary` ya incluye las dos clases.

### La misma convención en Vite

```ts
// vite.config.ts
css: {
  modules: { localsConvention: 'camelCaseOnly' },
},
```

La opción `localsConvention` tiene que tener el mismo valor en los dos lugares:

- En `tsconfig.app.json` define los **tipos**: qué nombres cree TypeScript que existen.
- En `vite.config.ts` define el **runtime**: qué nombres exporta Vite de verdad.

Si no coinciden, TypeScript te deja usar `styles.buttonPrimary`, pero en el navegador vale `undefined`.

| Valor | `.button-primary` en TypeScript |
|---|---|
| `none` | `styles["button-primary"]` |
| `camelCase` | las dos formas |
| `camelCaseOnly` | `styles.buttonPrimary` (la que usa este repo) |
| `dashes` | las dos formas, pero no convierte los `_` |
| `dashesOnly` | `styles.buttonPrimary`, sin convertir los `_` |

## Ejemplo 2: OpenAPI con Swagger Petstore

### Antes y ahora

Hasta ahora, para usar una spec OpenAPI desde TypeScript, lo habitual era generar los tipos con [openapi-typescript](https://openapi-ts.dev):

```sh
npx openapi-typescript petstore.json -o schema.d.ts
```

Y volver a correrlo cada vez que la spec cambiaba. Si alguien se olvidaba, los tipos quedaban desactualizados sin que nadie lo notara.

Con inspex, ese paso desaparece. La spec se importa directamente:

```ts
import type { components, paths } from './petstore.openapi.jsonc'
```

El compilador lee el JSON cada vez que chequea tipos. No hay archivos generados: el contrato es la única fuente. Y como inspex entrega los tipos con la misma forma que openapi-typescript, las librerías que ya los usaban funcionan sin cambios.

### 1. La spec

`src/api/petstore.openapi.jsonc` es la spec oficial de [Swagger Petstore](https://petstore3.swagger.io), la API de ejemplo del propio proyecto OpenAPI, descargada tal cual:

```sh
curl -o src/api/petstore.openapi.jsonc https://petstore3.swagger.io/api/v3/openapi.json
```

La extensión tiene que ser `.openapi.jsonc`: TypeScript no le pasa a un mapper archivos que terminan en `.json`. Todo JSON es JSONC válido, así que el archivo no necesita cambios.

### 2. El cliente

`src/api/client.ts` usa [openapi-fetch](https://openapi-ts.dev/openapi-fetch/), un cliente que recibe los tipos de la spec:

```ts
import createClient from 'openapi-fetch'
import type { components, paths } from './petstore.openapi.jsonc'

export const api = createClient<paths>({
  baseUrl: 'https://petstore3.swagger.io/api/v3',
})

export type Pet = components['schemas']['Pet']
```

`Pet` es un alias del esquema de la spec. Se actualiza solo si la spec cambia.

### 3. Uso en el componente

Fragmentos de `src/App.tsx`:

```ts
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
```

```ts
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
```

`response.ok` indica si el servidor respondió con un código 2xx. El `catch` cubre los fallos de red, cuando no llega ninguna respuesta.

Al escribir `api.GET('`, el editor sugiere solo las rutas que aceptan GET. Conoce los parámetros obligatorios de cada una, los valores permitidos (`status` solo acepta `'available'`, `'pending'` o `'sold'`) y el tipo de `data` en la respuesta.

### 4. Mocks con MSW

**La app no usa el servidor real de Petstore.** Los datos están simulados con [MSW](https://mswjs.io), que intercepta los pedidos en el navegador. Así la demo no depende de un servidor público que se resetea seguido y donde cualquiera agrega datos.

Los mocks en `src/mocks/handlers.ts` también están tipados desde la spec, con [openapi-msw](https://github.com/christoph-fricke/openapi-msw):

```ts
import { createOpenApiHttp } from 'openapi-msw'
import type { paths } from '../api/petstore.openapi.jsonc'

const http = createOpenApiHttp<paths>({
  baseUrl: 'https://petstore3.swagger.io/api/v3',
})

export const handlers = [
  http.get('/pet/findByStatus', ({ query, response }) => {
    const status = query.get('status') ?? 'available'
    return response(200).json(pets.filter((pet) => pet.status === status))
  }),
]
```

Un mismo JSON tipa lo que la app pide y lo que los mocks responden.

### Errores que detecta

Una ruta que no existe:

```
src/App.tsx(27,40): error TS2345: Argument of type '"/pet/findByStatuss"' is not
assignable to parameter of type 'PathsWithMethod<paths, "get">'.
```

Un mock que devuelve un valor que la spec no permite:

```
src/mocks/handlers.ts(19,5): error TS2322: Type '"disponible"' is not assignable
to type '"available" | "pending" | "sold" | undefined'.
```

### Tipos reutilizables

Además de `paths`, inspex exporta `components`, con los esquemas de la spec. El editor autocompleta cada nivel:

```ts
type Pet = components['schemas']['Pet']
type Order = components['schemas']['Order']

// Algo propio de una ruta, como sus parámetros:
type Filtro = paths['/pet/findByStatus']['get']['parameters']['query']
```

En la spec, de `Pet` solo son obligatorios `name` y `photoUrls`, así que `pet.id` es `number | undefined`. El componente filtra las mascotas sin `id` antes de mostrarlas, en vez de forzar el tipo con `!`.

## El flag `--runExternalCode`

Los content mappers ejecutan código de terceros, así que TypeScript exige habilitarlos de forma explícita. Por eso el script de build es:

```json
"build": "tsc -b --runExternalCode && vite build"
```

Sin el flag, `tsc` responde con `Content mappers require the '--runExternalCode' command line flag to be enabled.`

## Probarlo

Requiere **Node.js 26 o superior** (inspex lo necesita; css-modules-content-mapper funciona desde Node 22).

```sh
git clone https://github.com/HernandezDev/content-mappers-ts71.git
cd content-mappers-ts71
npm install
npm run dev
```

Para ver el chequeo de tipos:

```sh
npx tsc -b --runExternalCode
```

Para ver los errores, probá alguno de estos cambios y volvé a correrlo:

- `styles.buttonPrimary` por `styles.buttonPrimay` en `src/App.tsx`.
- `'/pet/findByStatus'` por `'/pets'` en `src/App.tsx`.
- `status: 'available'` por `status: 'disponible'` en `src/mocks/handlers.ts`.

## Desde un proyecto en blanco

```sh
npm create vite@latest mi-proyecto -- --template react-ts
cd mi-proyecto
npm install -D typescript@^7.1 css-modules-content-mapper inspex@0.2.0
npm install openapi-fetch
```

Después registrá los mappers en `tsconfig.app.json`, agregá `--runExternalCode` al script de build y configurá `localsConvention` en `vite.config.ts`, como se explica arriba.

Fijá la versión de inspex (`inspex@0.2.0`): sin versión, npm puede instalar una versión vacía publicada antes del paquete real. Confirmalo con `npm ls inspex`.

## Qué hace y qué no hace cada mapper

**css-modules-content-mapper**

- Exporta clases, IDs, `@keyframes`, `@value` y las claves de `:export`, todas tipadas como `string`.
- Excluye las clases marcadas con `:global(...)`.
- **No valida el CSS en sí.** Una propiedad mal escrita como `colr: red` no da error. Para eso existe [Stylelint](https://stylelint.io).
- Para Sass y Less hay mappers propios: `sass-content-mapper` y `less-content-mapper`.

**inspex**

- Entrega `paths`, `components` y `operations` con la misma forma que openapi-typescript.
- **Solo da tipos, no código.** No valida las respuestas en tiempo de ejecución: si el servidor devuelve algo distinto de lo que dice la spec, TypeScript no se entera.
- Lee OpenAPI 3.0 y 3.1 en JSON o JSONC. YAML todavía no está soportado.

## Versiones

- TypeScript 7.1.2
- css-modules-content-mapper 1.0.1
- inspex 0.2.0
- openapi-fetch 0.17, MSW 3 y openapi-msw 2
- Vite 8 y React 19

## Referencias

- [Announcing TypeScript 7.1](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)
- [css-modules-content-mapper](https://github.com/remcohaszing/css-modules-content-mapper)
- [inspex](https://github.com/chenxin-yan/inspex)
- [openapi-fetch](https://openapi-ts.dev/openapi-fetch/)
- [openapi-msw](https://github.com/christoph-fricke/openapi-msw)
- [Swagger Petstore](https://petstore3.swagger.io)
