# Interface InstallRuntime

## 🔧 Methods

### checksum

```ts
checksum(path: string, algorithm: string): Promise<string>
```
#### Parameters

- **path**: `string`
- **algorithm**: `string`
#### Return Type

- `Promise<string>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L120" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:120</a>
</p>


### download

```ts
download(files: InstallFile[]): Promise<void>
```
#### Parameters

- **files**: `InstallFile[]`
#### Return Type

- `Promise<void>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L121" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:121</a>
</p>


### java

```ts
java(command: JavaCommand): Promise<void>
```
#### Parameters

- **command**: `JavaCommand`
#### Return Type

- `Promise<void>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L122" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:122</a>
</p>


### materialize

```ts
materialize(operations: InstallMaterializeOperation[]): Promise<{ commit: any; rollback: any }>
```
#### Parameters

- **operations**: `InstallMaterializeOperation[]`
#### Return Type

- `Promise<{ commit: any; rollback: any }>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L123" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:123</a>
</p>


### remove

```ts
remove(paths: string[]): Promise<void>
```
#### Parameters

- **paths**: `string[]`
#### Return Type

- `Promise<void>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L127" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:127</a>
</p>


### stat

```ts
stat(path: string): Promise<{ mtimeMs: number; size: number } | undefined>
```
Return undefined for missing paths and non-files, including directories.
#### Parameters

- **path**: `string`
#### Return Type

- `Promise<{ mtimeMs: number; size: number } | undefined>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L119" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:119</a>
</p>


### validate

```ts
validate(path: string, validator: NonNullable<"json" | "file" | "zip" | "exists" | undefined>): Promise<boolean>
```
#### Parameters

- **path**: `string`
- **validator**: `NonNullable<"json" | "file" | "zip" | "exists" | undefined>`
#### Return Type

- `Promise<boolean>`

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L128" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:128</a>
</p>


