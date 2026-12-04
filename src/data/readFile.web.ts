export async function readPickedText(asset: { uri: string; file?: Blob }): Promise<string> {
  if (asset.file) return asset.file.text();
  return (await fetch(asset.uri)).text();
}
