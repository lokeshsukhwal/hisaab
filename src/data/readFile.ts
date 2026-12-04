import { File } from 'expo-file-system';

export async function readPickedText(asset: { uri: string }): Promise<string> {
  return new File(asset.uri).text();
}
