using System.IO;
using AngkorRoyale.Rendering;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace AngkorRoyale.EditorTools
{
    /// <summary>
    /// Generates the URP assets, post-processing profile, lighting, placeholder scene and Android
    /// settings through the Unity API. Runs once on first open and from the "Angkor Royale" menu.
    /// Existing assets and scenes are kept, so manual tweaks are not overwritten.
    /// </summary>
    [InitializeOnLoad]
    public static class AngkorProjectSetup
    {
        private const string SettingsDir = "Assets/Settings";
        private const string MaterialsDir = "Assets/Art/Environment/Materials";
        private const string ScenePath = "Assets/Scenes/AngkorGoldenHour.unity";
        private const string HighAssetPath = SettingsDir + "/URP_High.asset";
        private const string PostProcessDataPath =
            "Packages/com.unity.render-pipelines.universal/Runtime/Data/PostProcessData.asset";

        static AngkorProjectSetup()
        {
            EditorApplication.delayCall += RunOnFirstOpen;
        }

        private static void RunOnFirstOpen()
        {
            if (EditorApplication.isCompiling || EditorApplication.isUpdating)
            {
                EditorApplication.delayCall += RunOnFirstOpen;
                return;
            }

            if (!Application.isBatchMode && !File.Exists(ScenePath)) Run();
        }

        [MenuItem("Angkor Royale/Setup Visual Foundation")]
        public static void Run()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;

            EnsureFolder(SettingsDir);
            EnsureFolder(MaterialsDir);
            EnsureFolder("Assets/Scenes");

            UniversalRenderPipelineAsset mobile = GetOrCreatePipeline("Mobile", false);
            UniversalRenderPipelineAsset high = GetOrCreatePipeline("High", true);

            ConfigureQualityLevels(mobile, high);
            GraphicsSettings.defaultRenderPipeline = high;
            ConfigureAndroid();

            VolumeProfile profile = GetOrCreateVolumeProfile();
            if (!File.Exists(ScenePath)) CreateScene(profile);

            AssetDatabase.SaveAssets();
            Debug.Log("Angkor Royale visual foundation is ready. Open " + ScenePath + " and press Play.");
        }

        // ---------- URP ----------

        private static UniversalRenderPipelineAsset GetOrCreatePipeline(string tier, bool high)
        {
            string assetPath = $"{SettingsDir}/URP_{tier}.asset";
            var existing = AssetDatabase.LoadAssetAtPath<UniversalRenderPipelineAsset>(assetPath);
            if (existing != null) return existing;

            var renderer = ScriptableObject.CreateInstance<UniversalRendererData>();
            renderer.postProcessData = AssetDatabase.LoadAssetAtPath<PostProcessData>(PostProcessDataPath);
            AssetDatabase.CreateAsset(renderer, $"{SettingsDir}/URP_{tier}_Renderer.asset");
            if (high) AddAmbientOcclusion(renderer);

            UniversalRenderPipelineAsset pipeline = UniversalRenderPipelineAsset.Create(renderer);
            AssetDatabase.CreateAsset(pipeline, assetPath);

            var so = new SerializedObject(pipeline);
            SetBool(so, "m_SupportsHDR", true);
            SetInt(so, "m_MSAA", high ? 4 : 2);
            SetFloat(so, "m_RenderScale", high ? 1f : 0.8f);
            SetBool(so, "m_MainLightShadowsSupported", true);
            SetInt(so, "m_MainLightShadowmapResolution", high ? 2048 : 1024);
            SetFloat(so, "m_ShadowDistance", high ? 80f : 40f);
            SetInt(so, "m_ShadowCascadeCount", high ? 3 : 1);
            SetBool(so, "m_SoftShadowsSupported", high);
            SetInt(so, "m_AdditionalLightsPerObjectLimit", high ? 4 : 1);
            SetBool(so, "m_UseSRPBatcher", true);
            so.ApplyModifiedPropertiesWithoutUndo();
            EditorUtility.SetDirty(pipeline);
            return pipeline;
        }

        private static void AddAmbientOcclusion(UniversalRendererData renderer)
        {
            // Looked up by name because the feature class is not guaranteed to be public.
            System.Type type = System.Type.GetType(
                "UnityEngine.Rendering.Universal.ScreenSpaceAmbientOcclusion, Unity.RenderPipelines.Universal.Runtime");
            if (type == null)
            {
                Debug.LogWarning("SSAO feature not found; add it on URP_High_Renderer by hand.");
                return;
            }

            var feature = (ScriptableRendererFeature)ScriptableObject.CreateInstance(type);
            feature.name = "ScreenSpaceAmbientOcclusion";
            AssetDatabase.AddObjectToAsset(feature, renderer);
            AssetDatabase.TryGetGUIDAndLocalFileIdentifier(feature, out string _, out long localId);

            var so = new SerializedObject(renderer);
            SerializedProperty features = so.FindProperty("m_RendererFeatures");
            SerializedProperty map = so.FindProperty("m_RendererFeatureMap");
            features.arraySize++;
            features.GetArrayElementAtIndex(features.arraySize - 1).objectReferenceValue = feature;
            map.arraySize++;
            map.GetArrayElementAtIndex(map.arraySize - 1).longValue = localId;
            so.ApplyModifiedPropertiesWithoutUndo();
            EditorUtility.SetDirty(renderer);
        }

        private static void ConfigureQualityLevels(RenderPipelineAsset mobile, RenderPipelineAsset high)
        {
            Object settings = AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/QualitySettings.asset")[0];
            var so = new SerializedObject(settings);
            SerializedProperty levels = so.FindProperty("m_QualitySettings");
            levels.arraySize = 2;
            SetLevel(levels.GetArrayElementAtIndex(0), QualityTierController.MobileLevel, mobile);
            SetLevel(levels.GetArrayElementAtIndex(1), QualityTierController.HighLevel, high);
            SetInt(so, "m_CurrentQuality", 1);
            so.ApplyModifiedPropertiesWithoutUndo();
        }

        private static void SetLevel(SerializedProperty level, string name, RenderPipelineAsset pipeline)
        {
            level.FindPropertyRelative("name").stringValue = name;
            level.FindPropertyRelative("customRenderPipeline").objectReferenceValue = pipeline;
            level.FindPropertyRelative("vSyncCount").intValue = 0;
        }

        // ---------- Android ----------

        private static void ConfigureAndroid()
        {
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.companyName = "Kit Reaksa";
            PlayerSettings.productName = "Angkor Royale";
            // Differs from the web APK's id so both apps can be installed side by side.
            PlayerSettings.SetApplicationIdentifier(NamedBuildTarget.Android, "com.kitreaksa.angkorroyale.unity");
            PlayerSettings.SetScriptingBackend(NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.SetUseDefaultGraphicsAPIs(BuildTarget.Android, false);
            PlayerSettings.SetGraphicsAPIs(BuildTarget.Android,
                new[] { GraphicsDeviceType.Vulkan, GraphicsDeviceType.OpenGLES3 });
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.AutoRotation;
            PlayerSettings.allowedAutorotateToPortrait = false;
            PlayerSettings.allowedAutorotateToPortraitUpsideDown = false;
            PlayerSettings.allowedAutorotateToLandscapeLeft = true;
            PlayerSettings.allowedAutorotateToLandscapeRight = true;
            EditorUserBuildSettings.androidBuildSubtarget = MobileTextureSubtarget.ASTC;
        }

        // ---------- Post-processing ----------

        private static VolumeProfile GetOrCreateVolumeProfile()
        {
            string path = SettingsDir + "/GoldenHourVolume.asset";
            var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(path);
            if (profile != null) return profile;

            profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, path);

            var tonemapping = AddOverride<Tonemapping>(profile);
            tonemapping.mode.Override(TonemappingMode.ACES);

            var bloom = AddOverride<Bloom>(profile);
            bloom.threshold.Override(1.0f);
            bloom.intensity.Override(0.45f);
            bloom.scatter.Override(0.65f);

            var color = AddOverride<ColorAdjustments>(profile);
            color.postExposure.Override(0.15f);
            color.contrast.Override(10f);
            color.saturation.Override(8f);
            color.colorFilter.Override(new Color(1f, 0.95f, 0.87f));

            var balance = AddOverride<WhiteBalance>(profile);
            balance.temperature.Override(12f);

            var vignette = AddOverride<Vignette>(profile);
            vignette.intensity.Override(0.2f);

            EditorUtility.SetDirty(profile);
            return profile;
        }

        private static T AddOverride<T>(VolumeProfile profile) where T : VolumeComponent
        {
            T component = profile.Add<T>();
            component.name = typeof(T).Name;
            AssetDatabase.AddObjectToAsset(component, profile);
            return component;
        }

        // ---------- Scene (placeholder primitives only) ----------

        private static void CreateScene(VolumeProfile profile)
        {
            if (!EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            var sun = new GameObject("Sun").AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = Hex("#ffd29a");
            sun.intensity = 1.6f;
            sun.shadows = LightShadows.Soft;
            // Low sun in the west-south-west (+Z is north).
            sun.transform.rotation = Quaternion.Euler(24f, 67f, 0f);

            RenderSettings.sun = sun;
            RenderSettings.skybox = GetOrCreateSkybox();
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = Hex("#8fb0e0");
            RenderSettings.ambientEquatorColor = Hex("#d9b58a");
            RenderSettings.ambientGroundColor = Hex("#5a4a36");
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = Hex("#ead8b4");
            RenderSettings.fogStartDistance = 60f;
            RenderSettings.fogEndDistance = 520f;

            var camera = new GameObject("Main Camera").AddComponent<Camera>();
            camera.tag = "MainCamera";
            camera.gameObject.AddComponent<AudioListener>();
            camera.fieldOfView = 64f;
            camera.farClipPlane = 600f;
            camera.transform.position = new Vector3(8f, 4f, -22f);
            camera.transform.LookAt(new Vector3(0f, 7f, 20f));
            camera.GetUniversalAdditionalCameraData().renderPostProcessing = true;

            var volume = new GameObject("Global Volume").AddComponent<Volume>();
            volume.isGlobal = true;
            volume.sharedProfile = profile;

            new GameObject("Quality Tier").AddComponent<QualityTierController>();

            BuildPlaceholders();

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
        }

        private static void BuildPlaceholders()
        {
            Material grass = GetOrCreateMaterial("Grass", "#6f9a4a", 0.05f);
            Material stone = GetOrCreateMaterial("Sandstone", "#b3a184", 0.15f);
            Material gold = GetOrCreateMaterial("Gold", "#f0c14b", 0.6f);
            Material wood = GetOrCreateMaterial("Wood", "#8a5a33", 0.1f);
            Material leaf = GetOrCreateMaterial("PalmLeaf", "#5f8a3c", 0.1f);

            Spawn(PrimitiveType.Plane, "Ground", Vector3.zero, new Vector3(60f, 1f, 60f), grass);

            // Stepped temple with three towers, standing in for real Angkor art.
            for (int i = 0; i < 3; i++)
            {
                float width = 22f - i * 5f;
                Spawn(PrimitiveType.Cube, "Temple Tier " + i, new Vector3(0f, 1f + i * 2f, 25f),
                    new Vector3(width, 2f, width), stone);
            }

            BuildTower(new Vector3(0f, 6f, 25f), 5, stone, gold);
            BuildTower(new Vector3(-5f, 6f, 25f), 3, stone, gold);
            BuildTower(new Vector3(5f, 6f, 25f), 3, stone, gold);

            for (int i = 0; i < 8; i++)
            {
                float x = (i % 2 == 0 ? -1f : 1f) * (15f + i);
                float z = -4f + i * 5f;
                Spawn(PrimitiveType.Cylinder, "Palm Trunk", new Vector3(x, 5f, z), new Vector3(0.5f, 5f, 0.5f), wood);
                Spawn(PrimitiveType.Sphere, "Palm Crown", new Vector3(x, 10.5f, z), new Vector3(4f, 2f, 4f), leaf);
            }

            Spawn(PrimitiveType.Capsule, "Player Placeholder", new Vector3(3f, 0.9f, -12f),
                new Vector3(0.7f, 0.9f, 0.7f), wood);
        }

        private static void BuildTower(Vector3 basePosition, int levels, Material stone, Material gold)
        {
            float y = basePosition.y;
            for (int i = 0; i < levels; i++)
            {
                float width = 4f - i * (3f / levels);
                Spawn(PrimitiveType.Cylinder, "Tower Level", new Vector3(basePosition.x, y + 0.8f, basePosition.z),
                    new Vector3(width, 0.8f, width), stone);
                y += 1.6f;
            }

            Spawn(PrimitiveType.Sphere, "Tower Tip", new Vector3(basePosition.x, y + 0.5f, basePosition.z),
                new Vector3(0.8f, 1.4f, 0.8f), gold);
        }

        private static void Spawn(PrimitiveType type, string name, Vector3 position, Vector3 scale, Material material)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.position = position;
            go.transform.localScale = scale;
            go.GetComponent<Renderer>().sharedMaterial = material;
            if (name != "Player Placeholder")
            {
                GameObjectUtility.SetStaticEditorFlags(go, StaticEditorFlags.BatchingStatic
                    | StaticEditorFlags.OccluderStatic | StaticEditorFlags.OccludeeStatic);
            }
        }

        // ---------- Helpers ----------

        private static Material GetOrCreateSkybox()
        {
            string path = MaterialsDir + "/GoldenHourSky.mat";
            var material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material != null) return material;

            material = new Material(Shader.Find("Skybox/Procedural"));
            material.SetFloat("_SunSize", 0.05f);
            material.SetFloat("_AtmosphereThickness", 1.35f);
            material.SetColor("_SkyTint", Hex("#c9a27a"));
            material.SetColor("_GroundColor", Hex("#8a7358"));
            material.SetFloat("_Exposure", 1.15f);
            AssetDatabase.CreateAsset(material, path);
            return material;
        }

        private static Material GetOrCreateMaterial(string name, string hex, float smoothness)
        {
            string path = $"{MaterialsDir}/{name}.mat";
            var material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material != null) return material;

            material = new Material(Shader.Find("Universal Render Pipeline/Lit"));
            material.SetColor("_BaseColor", Hex(hex));
            material.SetFloat("_Smoothness", smoothness);
            material.enableInstancing = true;
            AssetDatabase.CreateAsset(material, path);
            return material;
        }

        private static Color Hex(string hex)
        {
            ColorUtility.TryParseHtmlString(hex, out Color color);
            return color;
        }

        private static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path)) return;
            string parent = Path.GetDirectoryName(path).Replace('\\', '/');
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, Path.GetFileName(path));
        }

        private static void SetBool(SerializedObject so, string name, bool value)
        {
            SerializedProperty p = Find(so, name);
            if (p != null) p.boolValue = value;
        }

        private static void SetInt(SerializedObject so, string name, int value)
        {
            SerializedProperty p = Find(so, name);
            if (p != null) p.intValue = value;
        }

        private static void SetFloat(SerializedObject so, string name, float value)
        {
            SerializedProperty p = Find(so, name);
            if (p != null) p.floatValue = value;
        }

        private static SerializedProperty Find(SerializedObject so, string name)
        {
            SerializedProperty p = so.FindProperty(name);
            if (p == null) Debug.LogWarning($"Setting '{name}' not found on {so.targetObject.name}.");
            return p;
        }
    }
}
