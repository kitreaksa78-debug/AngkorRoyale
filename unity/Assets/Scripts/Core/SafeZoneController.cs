using System;
using AngkorRoyale.Combat;
using UnityEngine;

namespace AngkorRoyale.Core
{
    /// <summary>
    /// Free Fire-style shrinking safe zone cylinder with countdown timer and outside-zone damage.
    /// </summary>
    public sealed class SafeZoneController : MonoBehaviour
    {
        public static SafeZoneController Instance { get; private set; }

        [SerializeField] private float startRadius = 95f;
        [SerializeField] private float endRadius = 8f;
        [SerializeField] private float shrinkDelaySeconds = 18f;
        [SerializeField] private float shrinkDurationSeconds = 95f;
        [SerializeField] private float damagePerSecondOutside = 6f;

        private float currentRadius;
        private float elapsed;
        private float damageTickTimer;
        private Transform zoneVisual;

        public Vector3 Center => transform.position;
        public float CurrentRadius => currentRadius;
        public float TimeUntilShrink => Mathf.Max(0f, shrinkDelaySeconds - elapsed);
        public bool IsShrinking => elapsed >= shrinkDelaySeconds && currentRadius > endRadius;

        public event Action<float, bool> OnZoneUpdated;

        private void Awake()
        {
            Instance = this;
            currentRadius = startRadius;
            CreateZoneWallVisual();
        }

        private void CreateZoneWallVisual()
        {
            GameObject cyl = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            cyl.name = "SafeZoneWall";
            Destroy(cyl.GetComponent<Collider>());
            cyl.transform.SetParent(transform, false);
            zoneVisual = cyl.transform;

            var mr = cyl.GetComponent<MeshRenderer>();
            var shader = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default");
            var mat = new Material(shader);
            mat.color = new Color(0.15f, 0.58f, 1f, 0.22f);
            mat.SetFloat("_Surface", 1f);
            mr.material = mat;
            UpdateVisualScale();
        }

        private void UpdateVisualScale()
        {
            if (zoneVisual == null) return;
            zoneVisual.localScale = new Vector3(currentRadius * 2f, 45f, currentRadius * 2f);
        }

        public bool IsInside(Vector3 position)
        {
            float dx = position.x - transform.position.x;
            float dz = position.z - transform.position.z;
            return (dx * dx + dz * dz) <= (currentRadius * currentRadius);
        }

        private void Update()
        {
            if (GameManager.Instance != null && GameManager.Instance.State != MatchState.Playing) return;

            elapsed += Time.deltaTime;
            if (elapsed >= shrinkDelaySeconds)
            {
                float t = Mathf.Clamp01((elapsed - shrinkDelaySeconds) / shrinkDurationSeconds);
                currentRadius = Mathf.Lerp(startRadius, endRadius, t);
                UpdateVisualScale();
            }

            OnZoneUpdated?.Invoke(TimeUntilShrink, IsShrinking);

            damageTickTimer += Time.deltaTime;
            if (damageTickTimer >= 1f)
            {
                damageTickTimer = 0f;
                ApplyOutsideDamage();
            }
        }

        private void ApplyOutsideDamage()
        {
            HealthSystem[] all = FindObjectsByType<HealthSystem>(FindObjectsSortMode.None);
            foreach (var hs in all)
            {
                if (hs != null && hs.IsAlive && !IsInside(hs.transform.position))
                {
                    hs.TakeDamage(damagePerSecondOutside, false, null, true);
                }
            }
        }
    }
}
