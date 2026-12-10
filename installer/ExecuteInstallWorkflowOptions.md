# Interface ExecuteInstallWorkflowOptions

## 🏷️ Properties

### attempts <Badge type="info" text="optional" />

```ts
attempts: number
```
*Inherited from: `ExecuteInstallManifestOptions.attempts`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L146" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:146</a>
</p>


### maxStages <Badge type="info" text="optional" />

```ts
maxStages: number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L173" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:173</a>
</p>


### now <Badge type="info" text="optional" />

```ts
now: () => number
```
*Inherited from: `ExecuteInstallManifestOptions.now`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L152" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:152</a>
</p>


### onEvent <Badge type="info" text="optional" />

```ts
onEvent: (event: InstallEvent) => void
```
*Inherited from: `ExecuteInstallManifestOptions.onEvent`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L153" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:153</a>
</p>


### random <Badge type="info" text="optional" />

```ts
random: () => number
```
*Inherited from: `ExecuteInstallManifestOptions.random`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L149" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:149</a>
</p>


### retryBaseDelay <Badge type="info" text="optional" />

```ts
retryBaseDelay: number
```
*Inherited from: `ExecuteInstallManifestOptions.retryBaseDelay`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L147" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:147</a>
</p>


### retryMaxDelay <Badge type="info" text="optional" />

```ts
retryMaxDelay: number
```
*Inherited from: `ExecuteInstallManifestOptions.retryMaxDelay`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L148" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:148</a>
</p>


### signal <Badge type="info" text="optional" />

```ts
signal: AbortSignal
```
*Inherited from: `ExecuteInstallManifestOptions.signal`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L151" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:151</a>
</p>


### wait <Badge type="info" text="optional" />

```ts
wait: (delay: number, signal?: AbortSignal) => Promise<void>
```
*Inherited from: `ExecuteInstallManifestOptions.wait`*

<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L150" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:150</a>
</p>


