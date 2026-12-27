using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace AngkorRoyale.EditorTools
{
    /// <summary>Builds a Unity High-3D Android APK (IL2CPP ARM64) locally or from GitHub Actions CI.</summary>
    public static class AngkorAndroidBuild
    {
        private const string OutputApkPath = "Builds/AngkorRoyale-Unity.apk";

        [MenuItem("Angkor Royale/Build Android APK")]
        public static void Build()
        {
            BuildInternal(exitOnFail: false, customOutputPath: OutputApkPath);
        }

        /// <summary>
        /// Entry point for GitHub Actions (game-ci/unity-builder) buildMethod.
        /// Automatically rebuilds the High-3D Battle Royale scene with real .glb models before compiling the APK.
        /// </summary>
        public static void BuildForCI()
        {
            Debug.Log("[Angkor CI] Refreshing AssetDatabase so glTFast imports all .glb models...");
            AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);

            Debug.Log("[Angkor CI] Building playable High-3D Battle Royale scene...");
            AngkorBattleRoyaleSetup.BuildPlayableScene();

            string buildPath = GetArg("-buildPath") ?? OutputApkPath;
            BuildInternal(exitOnFail: true, customOutputPath: buildPath);
        }

        private static void BuildInternal(bool exitOnFail, string customOutputPath)
        {
            string dir = Path.GetDirectoryName(customOutputPath);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

            string[] scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray();
            if (scenes.Length == 0)
            {
                Debug.LogError("No scenes found. Run Angkor Royale > Build Playable Battle Royale Scene first.");
                if (exitOnFail) EditorApplication.Exit(1);
                return;
            }

            var options = new BuildPlayerOptions
            {
                scenes = scenes,
                locationPathName = customOutputPath,
                target = BuildTarget.Android,
                options = BuildOptions.None
            };

            BuildReport report = BuildPipeline.BuildPlayer(options);
            Debug.Log($"Android build: {report.summary.result} ({report.summary.totalSize / (1024f * 1024f):F1} MB) -> {customOutputPath}");

            if (report.summary.result != BuildResult.Succeeded && exitOnFail)
            {
                EditorApplication.Exit(1);
            }
        }

        private static string GetArg(string flag)
        {
            string[] args = System.Environment.GetCommandLineArgs();
            for (int i = 0; i < args.Length - 1; i++)
            {
                if (args[i] == flag) return args[i + 1];
            }
            return null;
        }
    }
}
