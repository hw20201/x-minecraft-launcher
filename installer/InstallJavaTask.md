# Interface InstallJavaTask

## 🏷️ Properties

### dependsOn <Badge type="info" text="optional" />

```ts
dependsOn: string[]
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L73" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:73</a>
</p>


### id

```ts
id: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L66" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:66</a>
</p>


### metadata <Badge type="info" text="optional" />

```ts
metadata: Record<string, string | number | boolean>
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L74" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:74</a>
</p>


### outputs

```ts
outputs: InstallOutput[]
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L70" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:70</a>
</p>


### skipIfOutputsValid <Badge type="info" text="optional" />

```ts
skipIfOutputsValid: boolean
```
Set false when output files do not cover every command's side effects.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L72" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:72</a>
</p>


### strategies

```ts
strategies: JavaCommand[][]
```
Strategies are tried in order. Commands inside one strategy run sequentially.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L69" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:69</a>
</p>


### type

```ts
type: "java"
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L67" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:67</a>
</p>


