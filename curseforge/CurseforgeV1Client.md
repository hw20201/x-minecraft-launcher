# Class CurseforgeV1Client

Reference the https://docs.curseforge.com/#curseforge-core-api-mods
## 🏭 Constructors

### constructor

```ts
CurseforgeV1Client(apiKey: string, options: CurseforgeClientOptions): CurseforgeV1Client
```
#### Parameters

- **apiKey**: `string`
- **options**: `CurseforgeClientOptions`
#### Return Type

- `CurseforgeV1Client`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L583" target="_blank" rel="noreferrer">packages/curseforge/index.ts:583</a>
</p>


## 🏷️ Properties

### headers

```ts
headers: Record<string, string>
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L579" target="_blank" rel="noreferrer">packages/curseforge/index.ts:579</a>
</p>


## 🔧 Methods

### getCategories

```ts
getCategories(signal: AbortSignal): Promise<ModCategory[]>
```

#### Parameters

- **signal**: `AbortSignal`
#### Return Type

- `Promise<ModCategory[]>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L598" target="_blank" rel="noreferrer">packages/curseforge/index.ts:598</a>
</p>


### getFiles

```ts
getFiles(fileIds: number[], signal: AbortSignal): Promise<File[]>
```

#### Parameters

- **fileIds**: `number[]`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<File[]>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L726" target="_blank" rel="noreferrer">packages/curseforge/index.ts:726</a>
</p>


### getFingerprintsFuzzyMatchesByGameId

```ts
getFingerprintsFuzzyMatchesByGameId(gameId: number, fingerprints: number[], signal: AbortSignal): Promise<{ exactFingerprints: number[]; exactMatches: FingerprintMatch[]; isCacheBuilt: boolean; partialFingerprints: object; partialMatches: FingerprintMatch[]; unmatchedFingerprints: number[] } | { fuzzyMatches: FingerprintFuzzyMatch[] }>
```
#### Parameters

- **gameId**: `number`
- **fingerprints**: `number[]`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<{ exactFingerprints: number[]; exactMatches: FingerprintMatch[]; isCacheBuilt: boolean; partialFingerprints: object; partialMatches: FingerprintMatch[]; unmatchedFingerprints: number[] } | { fuzzyMatches: FingerprintFuzzyMatch[] }>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L859" target="_blank" rel="noreferrer">packages/curseforge/index.ts:859</a>
</p>


### getFingerprintsMatchesByGameId

```ts
getFingerprintsMatchesByGameId(gameId: number, fingerprints: number[], signal: AbortSignal): Promise<{ exactFingerprints: number[]; exactMatches: FingerprintMatch[]; isCacheBuilt: boolean; partialFingerprints: object; partialMatches: FingerprintMatch[]; unmatchedFingerprints: number[] }>
```
#### Parameters

- **gameId**: `number`
- **fingerprints**: `number[]`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<{ exactFingerprints: number[]; exactMatches: FingerprintMatch[]; isCacheBuilt: boolean; partialFingerprints: object; partialMatches: FingerprintMatch[]; unmatchedFingerprints: number[] }>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L815" target="_blank" rel="noreferrer">packages/curseforge/index.ts:815</a>
</p>


### getMod

```ts
getMod(modId: number, signal: AbortSignal): Promise<Mod>
```
Get the mod by mod Id.
#### Parameters

- **modId**: `number`
The id of mod
- **signal**: `AbortSignal`
#### Return Type

- `Promise<Mod>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L621" target="_blank" rel="noreferrer">packages/curseforge/index.ts:621</a>
</p>


### getModDescription

```ts
getModDescription(modId: number, signal: AbortSignal): Promise<string>
```

#### Parameters

- **modId**: `number`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<string>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L640" target="_blank" rel="noreferrer">packages/curseforge/index.ts:640</a>
</p>


### getModFile

```ts
getModFile(modId: number, fileId: number, signal: AbortSignal): Promise<File>
```

#### Parameters

- **modId**: `number`
- **fileId**: `number`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<File>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L685" target="_blank" rel="noreferrer">packages/curseforge/index.ts:685</a>
</p>


### getModFileChangelog

```ts
getModFileChangelog(modId: number, fileId: number, signal: AbortSignal): Promise<string>
```
https://docs.curseforge.com/#get-mod-file-changelog
#### Parameters

- **modId**: `number`
- **fileId**: `number`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<string>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L799" target="_blank" rel="noreferrer">packages/curseforge/index.ts:799</a>
</p>


### getModFiles

```ts
getModFiles(options: GetModFilesOptions, signal: AbortSignal): Promise<{ data: File[]; pagination: Pagination }>
```

#### Parameters

- **options**: `GetModFilesOptions`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<{ data: File[]; pagination: Pagination }>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L659" target="_blank" rel="noreferrer">packages/curseforge/index.ts:659</a>
</p>


### getMods

```ts
getMods(modIds: number[], signal: AbortSignal): Promise<Mod[]>
```

#### Parameters

- **modIds**: `number[]`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<Mod[]>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L704" target="_blank" rel="noreferrer">packages/curseforge/index.ts:704</a>
</p>


### searchMods

```ts
searchMods(options: SearchOptions, signal: AbortSignal): Promise<{ data: Mod[]; pagination: Pagination }>
```

#### Parameters

- **options**: `SearchOptions`
- **signal**: `AbortSignal`
#### Return Type

- `Promise<{ data: Mod[]; pagination: Pagination }>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/curseforge/index.ts#L748" target="_blank" rel="noreferrer">packages/curseforge/index.ts:748</a>
</p>


