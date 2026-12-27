using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace AngkorRoyale.EditorTools
{
    /// <summary>Builds a test APK (debug signed) into unity/Builds/.</summary>
    public static class AngkorAndroidBuild
    {
        [MenuItem("Angkor Royale/Build Android APK")]
        public static void Build()
        {
            Directory.CreateDirectory("Builds");
            var options = new BuildPlayerOptions
            {
                scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray(),
                locationPathName = "Builds/AngkorRoyale-Unity.apk",
                target = BuildTarget.Android,
                options = BuildOptions.None
            };

            if (options.scenes.Length == 0)
            {
                Debug.LogError("No scenes. Run Angkor Royale > Setup Visual Foundation first.");
                return;
            }

            BuildReport report = BuildPipeline.BuildPlayer(options);
            Debug.Log($"Android build: {report.summary.result} -> {options.locationPathName}");
        }
    }
}
