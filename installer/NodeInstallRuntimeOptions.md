# Interface NodeInstallRuntimeOptions

## 🏷️ Properties

### checksum <Badge type="info" text="optional" />

```ts
checksum: (path: string, algorithm: string) => Promise<string>
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L493" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:493</a>
</p>


### download <Badge type="info" text="optional" />

```ts
download: (files: InstallFile[]) => Promise<void>
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L494" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:494</a>
</p>


### runJava <Badge type="info" text="optional" />

```ts
runJava: (command: JavaCommand) => Promise<void>
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L495" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:495</a>
</p>


### signal <Badge type="info" text="optional" />

```ts
signal: AbortSignal
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L492" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:492</a>
</p>


