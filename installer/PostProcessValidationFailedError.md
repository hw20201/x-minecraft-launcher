# Class PostProcessValidationFailedError

## 🏭 Constructors

### constructor

```ts
PostProcessValidationFailedError(jarPath: string, commands: string[], message: string, file: string, expect: string, actual: string): PostProcessValidationFailedError
```
#### Parameters

- **jarPath**: `string`
- **commands**: `string[]`
- **message**: `string`
- **file**: `string`
- **expect**: `string`
- **actual**: `string`
#### Return Type

- `PostProcessValidationFailedError`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L516" target="_blank" rel="noreferrer">packages/installer/profile.ts:516</a>
</p>


## 🏷️ Properties

### actual <Badge type="tip" text="readonly" />

```ts
actual: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L522" target="_blank" rel="noreferrer">packages/installer/profile.ts:522</a>
</p>


### commands <Badge type="tip" text="readonly" />

```ts
commands: string[]
```
*Inherited from: `PostProcessFailedError.commands`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L493" target="_blank" rel="noreferrer">packages/installer/profile.ts:493</a>
</p>


### exitCode <Badge type="info" text="optional" /> <Badge type="tip" text="readonly" />

```ts
exitCode: number | null
```
*Inherited from: `PostProcessFailedError.exitCode`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L487" target="_blank" rel="noreferrer">packages/installer/profile.ts:487</a>
</p>


### expect <Badge type="tip" text="readonly" />

```ts
expect: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L521" target="_blank" rel="noreferrer">packages/installer/profile.ts:521</a>
</p>


### file <Badge type="tip" text="readonly" />

```ts
file: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L520" target="_blank" rel="noreferrer">packages/installer/profile.ts:520</a>
</p>


### jarPath <Badge type="tip" text="readonly" />

```ts
jarPath: string
```
*Inherited from: `PostProcessFailedError.jarPath`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L492" target="_blank" rel="noreferrer">packages/installer/profile.ts:492</a>
</p>


### name

```ts
name: string = 'PostProcessValidationFailedError'
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L527" target="_blank" rel="noreferrer">packages/installer/profile.ts:527</a>
</p>


### processor <Badge type="tip" text="readonly" />

```ts
processor: string
```
*Inherited from: `PostProcessFailedError.processor`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L486" target="_blank" rel="noreferrer">packages/installer/profile.ts:486</a>
</p>


### processorOutput <Badge type="info" text="optional" /> <Badge type="tip" text="readonly" />

```ts
processorOutput: string
```
*Inherited from: `PostProcessFailedError.processorOutput`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L489" target="_blank" rel="noreferrer">packages/installer/profile.ts:489</a>
</p>


### processSignal <Badge type="info" text="optional" /> <Badge type="tip" text="readonly" />

```ts
processSignal: string | null
```
*Inherited from: `PostProcessFailedError.processSignal`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/profile.ts#L488" target="_blank" rel="noreferrer">packages/installer/profile.ts:488</a>
</p>


