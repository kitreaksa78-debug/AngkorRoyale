using System.IO;
using AngkorRoyale.AI;
using AngkorRoyale.Combat;
using AngkorRoyale.Core;
using AngkorRoyale.Player;
using AngkorRoyale.Rendering;
using AngkorRoyale.UI;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace AngkorRoyale.EditorTools
{
    /// <summary>
    /// One-click generator for a playable High-3D golden-hour Angkor Royale Battle Royale scene.
    /// Automatically loads real .glb 3D models from Assets/Art/Models/ via glTFast when imported.
    /// </summary>
    public static class AngkorBattleRoyaleSetup
    {
        private const string ScenePath = "Assets/Scenes/AngkorBattleRoyale.unity";
        private const string SettingsDir = "Assets/Settings";
        private const string ModelsDir = "Assets/Art/Models";

        [MenuItem("Angkor Royale/Build Playable Battle Royale Scene")]
        public static void BuildPlayableScene()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode) return;

            // Ensure URP High/Mobile pipeline & Android IL2CPP ARM64 settings exist.
            AngkorProjectSetup.Run();

            if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            // Golden-hour Lighting & Fog
            var sun = new GameObject("Sun").AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = new Color(1f, 0.84f, 0.62f);
            sun.intensity = 1.9f;
            sun.shadows = LightShadows.Soft;
            sun.transform.rotation = Quaternion.Euler(26f, 62f, 0f);
            RenderSettings.sun = sun;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.55f, 0.69f, 0.88f);
            RenderSettings.ambientEquatorColor = new Color(0.85f, 0.72f, 0.56f);
            RenderSettings.ambientGroundColor = new Color(0.32f, 0.27f, 0.19f);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(0.92f, 0.84f, 0.70f);
            RenderSettings.fogStartDistance = 65f;
            RenderSettings.fogEndDistance = 320f;

            // Post Processing Volume
            var profile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(SettingsDir + "/GoldenHourVolume.asset");
            if (profile != null)
            {
                var vol = new GameObject("Global Volume").AddComponent<Volume>();
                vol.isGlobal = true;
                vol.sharedProfile = profile;
            }

            // Quality Controller
            new GameObject("Quality Tier").AddComponent<QualityTierController>();

            // Ground Arena
            var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = "AngkorGround";
            ground.transform.localScale = new Vector3(24f, 1f, 24f);
            ApplyPbrColor(ground, new Color(0.33f, 0.42f, 0.24f), 0.18f, 0.0f);

            // Real .glb Houses + Angkor Temple cover
            BuildArenaCover();

            // Game Manager & Safe Zone
            var gm = new GameObject("GameManager").AddComponent<GameManager>();
            gm.SetStartingBots(11);
            new GameObject("SafeZone").AddComponent<SafeZoneController>();

            // Player Character Rig (uses real char_soldier.glb + weapon_rifle.glb)
            GameObject playerGo = CreateCharacter(
                "Player",
                new Vector3(0f, 0.05f, -32f),
                "char_soldier.glb",
                "weapon_rifle.glb",
                new Color(0.18f, 0.48f, 0.88f),
                true);
            playerGo.tag = "Player";

            // TPS Camera
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            camGo.AddComponent<AudioListener>();
            cam.fieldOfView = 64f;
            cam.farClipPlane = 450f;
            cam.GetUniversalAdditionalCameraData().renderPostProcessing = true;
            var tpsCam = camGo.AddComponent<ThirdPersonCamera>();
            tpsCam.SetTarget(playerGo.transform);

            // Wire Player Components
            var cc = playerGo.AddComponent<CharacterController>();
            cc.height = 1.8f;
            cc.radius = 0.38f;
            cc.center = new Vector3(0f, 0.9f, 0f);

            var hs = playerGo.AddComponent<HealthSystem>();
            hs.Configure(true, 100f, 60f);

            var muzzle = new GameObject("MuzzlePoint").transform;
            muzzle.SetParent(playerGo.transform, false);
            muzzle.localPosition = new Vector3(0.32f, 1.32f, 0.72f);

            var ws = playerGo.AddComponent<WeaponSystem>();
            ws.SetReferences(cam, muzzle);

            var controller = playerGo.AddComponent<ThirdPersonShooterController>();
            controller.SetReferences(tpsCam, ws, hs);

            // Spawn 11 Enemy Bots alternating real char_soldier.glb & char_girl.glb
            string[] botModels = { "char_soldier.glb", "char_girl.glb" };
            string[] botWeapons = { "weapon_rifle.glb", "weapon_smg.glb", "weapon_shotgun.glb", "weapon_sniper.glb" };
            for (int i = 0; i < 11; i++)
            {
                float angle = (i / 11f) * Mathf.PI * 2f;
                float radius = Random.Range(28f, 75f);
                Vector3 pos = new Vector3(Mathf.Cos(angle) * radius, 0.05f, Mathf.Sin(angle) * radius);
                GameObject botGo = CreateCharacter(
                    $"Bot_{i + 1}",
                    pos,
                    botModels[i % botModels.Length],
                    botWeapons[i % botWeapons.Length],
                    new Color(0.85f, 0.24f, 0.2f),
                    false);
                var bhs = botGo.AddComponent<HealthSystem>();
                bhs.Configure(false, 85f, 25f);
                var ai = botGo.AddComponent<BotAI>();
                ai.SetTarget(playerGo.transform);
            }

            // Mobile Touch HUD
            var hud = new GameObject("MobileHUD").AddComponent<MobileHUDController>();
            hud.Bind(controller, tpsCam, ws, hs);

            // Save Scene & add as index 0 in Build Settings
            Directory.CreateDirectory("Assets/Scenes");
            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            AssetDatabase.SaveAssets();

            Debug.Log("Angkor Royale High-3D playable scene created at " + ScenePath);
        }

        private static GameObject TryInstantiateGlb(string fileName, Transform parent)
        {
            string assetPath = $"{ModelsDir}/{fileName}";
            GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>(assetPath);
            if (prefab == null)
            {
                Debug.LogWarning($"[Angkor] Model not yet imported: {assetPath} (install com.unity.cloud.gltfast). Using fallback.");
                return null;
            }

            var instance = (GameObject)PrefabUtility.InstantiatePrefab(prefab, parent);
            if (instance == null) instance = Object.Instantiate(prefab, parent);
            instance.name = Path.GetFileNameWithoutExtension(fileName);
            return instance;
        }

        private static GameObject CreateCharacter(string name, Vector3 position, string charModel, string weaponModel, Color fallbackColor, bool isPlayer)
        {
            var root = new GameObject(name);
            root.transform.position = position;

            // Try real 3D .glb character model first
            GameObject model = TryInstantiateGlb(charModel, root.transform);
            if (model != null)
            {
                model.transform.localPosition = Vector3.zero;
                NormalizeModelHeight(model, 1.8f);

                // Ensure bots have body + head colliders for hit/headshot detection
                if (!isPlayer)
                {
                    var bodyCol = root.AddComponent<CapsuleCollider>();
                    bodyCol.height = 1.45f;
                    bodyCol.radius = 0.36f;
                    bodyCol.center = new Vector3(0f, 0.72f, 0f);

                    var headHit = new GameObject("Head");
                    headHit.transform.SetParent(root.transform, false);
                    headHit.transform.localPosition = new Vector3(0f, 1.62f, 0f);
                    var headCol = headHit.AddComponent<SphereCollider>();
                    headCol.radius = 0.24f;
                }
            }
            else
            {
                // Fallback primitives if glTFast isn't installed yet
                var body = GameObject.CreatePrimitive(PrimitiveType.Capsule);
                body.name = "Body";
                body.transform.SetParent(root.transform, false);
                body.transform.localPosition = new Vector3(0f, 0.9f, 0f);
                body.transform.localScale = new Vector3(0.68f, 0.65f, 0.5f);
                ApplyPbrColor(body, fallbackColor, 0.35f, 0.1f);
                if (isPlayer) Object.DestroyImmediate(body.GetComponent<Collider>());

                var head = GameObject.CreatePrimitive(PrimitiveType.Sphere);
                head.name = "Head";
                head.transform.SetParent(root.transform, false);
                head.transform.localPosition = new Vector3(0f, 1.66f, 0f);
                head.transform.localScale = Vector3.one * 0.42f;
                ApplyPbrColor(head, new Color(0.88f, 0.72f, 0.56f), 0.25f, 0.0f);
                if (isPlayer) Object.DestroyImmediate(head.GetComponent<Collider>());
            }

            // Try real 3D .glb weapon model in right hand
            GameObject gun = TryInstantiateGlb(weaponModel, root.transform);
            if (gun != null)
            {
                gun.transform.localPosition = new Vector3(0.32f, 1.24f, 0.42f);
                NormalizeModelHeight(gun, 0.35f);
                foreach (var c in gun.GetComponentsInChildren<Collider>()) Object.DestroyImmediate(c);
            }
            else
            {
                var gunBox = GameObject.CreatePrimitive(PrimitiveType.Cube);
                gunBox.name = "WeaponMesh";
                gunBox.transform.SetParent(root.transform, false);
                gunBox.transform.localPosition = new Vector3(0.32f, 1.25f, 0.42f);
                gunBox.transform.localScale = new Vector3(0.11f, 0.14f, 0.68f);
                ApplyPbrColor(gunBox, new Color(0.15f, 0.16f, 0.18f), 0.65f, 0.85f);
                Object.DestroyImmediate(gunBox.GetComponent<Collider>());
            }

            return root;
        }

        private static void BuildArenaCover()
        {
            var env = new GameObject("Environment").transform;
            Color sandstone = new Color(0.62f, 0.54f, 0.42f);

            // Central Angkor temple tower placeholder
            var templeBase = GameObject.CreatePrimitive(PrimitiveType.Cube);
            templeBase.name = "AngkorTempleBase";
            templeBase.transform.SetParent(env, false);
            templeBase.transform.position = new Vector3(0f, 2f, 8f);
            templeBase.transform.localScale = new Vector3(14f, 4f, 14f);
            ApplyPbrColor(templeBase, sandstone, 0.22f, 0.05f);

            var templeTop = GameObject.CreatePrimitive(PrimitiveType.Cube);
            templeTop.name = "AngkorTempleTower";
            templeTop.transform.SetParent(env, false);
            templeTop.transform.position = new Vector3(0f, 7f, 8f);
            templeTop.transform.localScale = new Vector3(6f, 6f, 6f);
            ApplyPbrColor(templeTop, sandstone * 0.92f, 0.24f, 0.05f);

            // Place real Khmer/SEA houses around the map
            string[] houseModels = { "house_bamboo.glb", "house_malay.glb", "house_nipa.glb", "house_thai.glb" };
            for (int i = 0; i < 8; i++)
            {
                float angle = (i / 8f) * Mathf.PI * 2f;
                float dist = (i % 2 == 0) ? 34f : 56f;
                Vector3 pos = new Vector3(Mathf.Cos(angle) * dist, 0f, Mathf.Sin(angle) * dist);
                Quaternion rot = Quaternion.Euler(0f, -angle * Mathf.Rad2Deg + 90f, 0f);

                GameObject house = TryInstantiateGlb(houseModels[i % houseModels.Length], env);
                if (house != null)
                {
                    house.transform.SetPositionAndRotation(pos, rot);
                    NormalizeModelHeight(house, 6.2f);
                    // Add MeshColliders to imported meshes so bullets & players collide properly
                    foreach (var mf in house.GetComponentsInChildren<MeshFilter>())
                    {
                        if (mf.sharedMesh != null && mf.GetComponent<Collider>() == null)
                        {
                            mf.gameObject.AddComponent<MeshCollider>();
                        }
                    }
                }
                else
                {
                    var wall = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    wall.name = $"Cover_{i}";
                    wall.transform.SetParent(env, false);
                    wall.transform.SetPositionAndRotation(pos + Vector3.up * 1.5f, rot);
                    wall.transform.localScale = new Vector3(7.5f, 3f, 2.2f);
                    ApplyPbrColor(wall, sandstone, 0.2f, 0.0f);
                }
            }
        }

        private static void NormalizeModelHeight(GameObject go, float targetHeight)
        {
            var renderers = go.GetComponentsInChildren<Renderer>();
            if (renderers.Length == 0) return;

            Bounds b = renderers[0].bounds;
            for (int i = 1; i < renderers.Length; i++) b.Encapsulate(renderers[i].bounds);

            if (b.size.y > 0.001f)
            {
                float scale = targetHeight / b.size.y;
                go.transform.localScale *= scale;

                // Re-ground bottom of model to local y = 0 for characters and houses
                if (targetHeight > 1.0f)
                {
                    b = renderers[0].bounds;
                    for (int i = 1; i < renderers.Length; i++) b.Encapsulate(renderers[i].bounds);
                    go.transform.position += Vector3.up * (go.transform.position.y - b.min.y);
                }
            }
        }

        private static void ApplyPbrColor(GameObject go, Color color, float smoothness, float metallic)
        {
            var mr = go.GetComponent<MeshRenderer>();
            if (mr == null) return;
            var shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            var mat = new Material(shader);
            mat.color = color;
            mat.SetFloat("_Smoothness", smoothness);
            mat.SetFloat("_Metallic", metallic);
            mat.enableInstancing = true;
            mr.material = mat;
        }
    }
}
