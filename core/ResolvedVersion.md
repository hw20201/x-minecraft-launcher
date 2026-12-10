# Interface ResolvedVersion

The resolved version for launcher.
It could be a combination of multiple versions as there might be some inheritions.

You can get resolved version of a Minecraft by calling [Version.parse](#Version.parse).
## 🏷️ Properties

### arguments

```ts
arguments: { game: LaunchArgument[]; jvm: LaunchArgument[] }
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L29" target="_blank" rel="noreferrer">packages/core/version.ts:29</a>
</p>


### assetIndex <Badge type="info" text="optional" />

```ts
assetIndex: AssetIndex
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L37" target="_blank" rel="noreferrer">packages/core/version.ts:37</a>
</p>


### assets

```ts
assets: string
```
The asset index id of this version. Should be something like ``1.14``, ``1.12``
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L41" target="_blank" rel="noreferrer">packages/core/version.ts:41</a>
</p>


### compatibleJavaMajors <Badge type="info" text="optional" />

```ts
compatibleJavaMajors: number[]
```
Explicit supported Java majors supplied by a Prism / MultiMC pack.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L67" target="_blank" rel="noreferrer">packages/core/version.ts:67</a>
</p>


### downloads

```ts
downloads: { client?: Download; server?: Download; [key: string]: Download | undefined }
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L42" target="_blank" rel="noreferrer">packages/core/version.ts:42</a>
</p>


### id

```ts
id: string
```
The id of the version, should be identical to the version folder.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L28" target="_blank" rel="noreferrer">packages/core/version.ts:28</a>
</p>


### inheritances

```ts
inheritances: string[]
```
The version inheritances of this whole resolved version.

The first element is this version, and the last element is the root Minecraft version.
The dependencies of ``[a, b, c]`` should be ``a -> b -> c``, where c is a Minecraft version.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L82" target="_blank" rel="noreferrer">packages/core/version.ts:82</a>
</p>


### javaVersion

```ts
javaVersion: JavaVersion
```
Recommended java version
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L63" target="_blank" rel="noreferrer">packages/core/version.ts:63</a>
</p>


### libraries

```ts
libraries: ResolvedLibrary[]
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L47" target="_blank" rel="noreferrer">packages/core/version.ts:47</a>
</p>


### logging <Badge type="info" text="optional" />

```ts
logging: { [key: string]: { argument: string; file: Download & { id: string }; type: string } }
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L53" target="_blank" rel="noreferrer">packages/core/version.ts:53</a>
</p>


### mainClass

```ts
mainClass: string
```
The main class full qualified name
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L36" target="_blank" rel="noreferrer">packages/core/version.ts:36</a>
</p>


### minecraftDirectory

```ts
minecraftDirectory: string
```
The minecraft directory of this version
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L75" target="_blank" rel="noreferrer">packages/core/version.ts:75</a>
</p>


### minecraftVersion

```ts
minecraftVersion: string
```
The minecraft version of this version
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L71" target="_blank" rel="noreferrer">packages/core/version.ts:71</a>
</p>


### minimumLauncherVersion

```ts
minimumLauncherVersion: number
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L49" target="_blank" rel="noreferrer">packages/core/version.ts:49</a>
</p>


### pathChain

```ts
pathChain: string[]
```
All array of json file paths.

It's the chain of inherits json path. The root json will be the last element of the array.
The first element is the user provided version.
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L90" target="_blank" rel="noreferrer">packages/core/version.ts:90</a>
</p>


### releaseTime

```ts
releaseTime: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L50" target="_blank" rel="noreferrer">packages/core/version.ts:50</a>
</p>


### time

```ts
time: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L51" target="_blank" rel="noreferrer">packages/core/version.ts:51</a>
</p>


### type

```ts
type: string
```
<p style="font-size: 14px; color: var(--vp-c-text-2)">
<strong>Defined in:</strong> <a href="https://github.com/Voxelum/x-minecraft-launcher/blob/master/packages/core/version.ts#L52" target="_blank" rel="noreferrer">packages/core/version.ts:52</a>
</p>


