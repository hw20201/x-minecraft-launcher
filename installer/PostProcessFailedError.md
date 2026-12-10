# Class PostProcessFailedError

## 🏭 Constructors

### constructor

```ts
PostProcessFailedError(jarPath: string, commands: string[], message: string, options: { exitCode?: number | null; output?: string; signal?: string | null }): PostProcessFailedError
```
#### Parameters

- **jarPath**: `string`
- **commands**: `string[]`
- **message**: `string`
- **options**: `{ exitCode?: number | null; output?: string; signal?: string | null }`
#### Return Type

- `PostProcessFailedError`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L491" target="_blank" rel="noreferrer">packages/installer/profile.ts:491</a>
</p>


## 🏷️ Properties

### commands <Badge type="tip" text="readonly" />

```ts
commands: string[]
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L493" target="_blank" rel="noreferrer">packages/installer/profile.ts:493</a>
</p>


### exitCode <Badge type="info" text="optional" /> <Badge type="tip" text="readonly" />

```ts
exitCode: number | null
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L487" target="_blank" rel="noreferrer">packages/installer/profile.ts:487</a>
</p>


### jarPath <Badge type="tip" text="readonly" />

```ts
jarPath: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L492" target="_blank" rel="noreferrer">packages/installer/profile.ts:492</a>
</p>


### name

```ts
name: string = 'PostProcessFailedError'
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L512" target="_blank" rel="noreferrer">packages/installer/profile.ts:512</a>
</p>


### processor <Badge type="tip" text="readonly" />

```ts
processor: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L486" target="_blank" rel="noreferrer">packages/installer/profile.ts:486</a>
</p>


### processorOutput <Badge type="info" text="optional" /> <Badge type="tip" text="readonly" />

```ts
processorOutput: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L489" target="_blank" rel="noreferrer">packages/installer/profile.ts:489</a>
</p>


### processSignal <Badge type="info" text="optional" /> <Badge type="tip" text="readonly" />

```ts
processSignal: string | null
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L488" target="_blank" rel="noreferrer">packages/installer/profile.ts:488</a>
</p>


