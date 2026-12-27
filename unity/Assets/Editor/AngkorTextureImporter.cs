using UnityEditor;

namespace AngkorRoyale.EditorTools
{
    /// <summary>
    /// ASTC presets for textures under Assets/Art, applied on first import only.
    /// Name suffixes: _Normal (normal map); _Mask, _Roughness, _Metallic, _AO (linear data).
    /// </summary>
    public sealed class AngkorTextureImporter : AssetPostprocessor
    {
        private void OnPreprocessTexture()
        {
            if (!assetPath.StartsWith("Assets/Art/")) return;

            var importer = (TextureImporter)assetImporter;
            if (!importer.importSettingsMissing) return; // keep manual changes

            string name = System.IO.Path.GetFileNameWithoutExtension(assetPath);
            bool isNormal = name.EndsWith("_Normal");
            if (isNormal) importer.textureType = TextureImporterType.NormalMap;
            if (name.EndsWith("_Mask") || name.EndsWith("_Roughness")
                || name.EndsWith("_Metallic") || name.EndsWith("_AO"))
            {
                importer.sRGBTexture = false;
            }

            TextureImporterPlatformSettings android = importer.GetPlatformTextureSettings("Android");
            android.overridden = true;
            android.maxTextureSize = 2048;
            android.format = isNormal ? TextureImporterFormat.ASTC_4x4 : TextureImporterFormat.ASTC_6x6;
            importer.SetPlatformTextureSettings(android);
        }
    }
}
