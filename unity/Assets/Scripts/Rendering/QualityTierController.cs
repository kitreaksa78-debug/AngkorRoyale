using UnityEngine;

namespace AngkorRoyale.Rendering
{
    /// <summary>
    /// Picks the "Mobile" or "High" quality level at start-up and remembers a manual choice.
    /// </summary>
    public sealed class QualityTierController : MonoBehaviour
    {
        public const string MobileLevel = "Mobile";
        public const string HighLevel = "High";
        private const string PrefKey = "angkor.qualityTier";

        [Header("High tier is chosen only when the device meets both limits")]
        [SerializeField] private int highMinSystemMemoryMb = 5500;
        [SerializeField] private int highMinGraphicsMemoryMb = 2000;

        private void Awake()
        {
            string saved = PlayerPrefs.GetString(PrefKey, string.Empty);
            Apply(string.IsNullOrEmpty(saved) ? Detect() : saved);
        }

        /// <summary>Call from a settings menu; the choice is saved.</summary>
        public void SetTier(string levelName)
        {
            PlayerPrefs.SetString(PrefKey, levelName);
            PlayerPrefs.Save();
            Apply(levelName);
        }

        private string Detect()
        {
            bool strong = SystemInfo.systemMemorySize >= highMinSystemMemoryMb
                          && SystemInfo.graphicsMemorySize >= highMinGraphicsMemoryMb;
            return strong ? HighLevel : MobileLevel;
        }

        private static void Apply(string levelName)
        {
            int index = System.Array.IndexOf(QualitySettings.names, levelName);
            if (index < 0)
            {
                Debug.LogWarning($"Quality level '{levelName}' not found. Run Angkor Royale > Setup Visual Foundation.");
                return;
            }

            QualitySettings.SetQualityLevel(index, true);
            Application.targetFrameRate = levelName == HighLevel ? 60 : 30;
        }
    }
}
