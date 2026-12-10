# Interface ExecuteInstallManifestOptions

## 🏷️ Properties

### attempts <Badge type="info" text="optional" />

```ts
attempts: number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L146" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:146</a>
</p>


### now <Badge type="info" text="optional" />

```ts
now: () => number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L152" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:152</a>
</p>


### onEvent <Badge type="info" text="optional" />

```ts
onEvent: (event: InstallEvent) => void
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L153" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:153</a>
</p>


### random <Badge type="info" text="optional" />

```ts
random: () => number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L149" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:149</a>
</p>


### retryBaseDelay <Badge type="info" text="optional" />

```ts
retryBaseDelay: number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L147" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:147</a>
</p>


### retryMaxDelay <Badge type="info" text="optional" />

```ts
retryMaxDelay: number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L148" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:148</a>
</p>


### signal <Badge type="info" text="optional" />

```ts
signal: AbortSignal
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L151" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:151</a>
</p>


### wait <Badge type="info" text="optional" />

```ts
wait: (delay: number, signal?: AbortSignal) => Promise<void>
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L150" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:150</a>
</p>


