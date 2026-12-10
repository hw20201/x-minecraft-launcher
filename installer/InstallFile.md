# Interface InstallFile

## 🏷️ Properties

### checksum <Badge type="info" text="optional" />

```ts
checksum: InstallFileChecksum
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L34" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:34</a>
</p>


### path

```ts
path: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L31" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:31</a>
</p>


### replace <Badge type="info" text="optional" />

```ts
replace: boolean
```
Replace the existing file before trusting any cached validation state.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L39" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:39</a>
</p>


### size <Badge type="info" text="optional" />

```ts
size: number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L33" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:33</a>
</p>


### trustExistingSize <Badge type="info" text="optional" />

```ts
trustExistingSize: boolean
```
Trust an existing file with the expected size, but still checksum newly downloaded content.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L37" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:37</a>
</p>


### urls

```ts
urls: string[]
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L32" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:32</a>
</p>


### validatedAt <Badge type="info" text="optional" />

```ts
validatedAt: number
```
Last timestamp at which this exact file was known to be valid.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L41" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:41</a>
</p>


### validator <Badge type="info" text="optional" />

```ts
validator: "json" | "file" | "zip" | "exists"
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/installer/installManifest.ts#L35" target="_blank" rel="noreferrer">packages/installer/installManifest.ts:35</a>
</p>


