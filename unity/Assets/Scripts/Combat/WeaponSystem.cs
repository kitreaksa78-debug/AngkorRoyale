using System;
using System.Collections;
using UnityEngine;

namespace AngkorRoyale.Combat
{
    /// <summary>
    /// Handles weapon slots, raycast shooting, headshot detection, recoil, reload, and tracer FX.
    /// </summary>
    public sealed class WeaponSystem : MonoBehaviour
    {
        [SerializeField] private Camera aimCamera;
        [SerializeField] private Transform muzzlePoint;
        [SerializeField] private LayerMask hitMask = ~0;

        private WeaponSpec[] weapons;
        private int[] currentAmmo;
        private int[] reserveAmmo;
        private int activeIndex;
        private float nextFireTime;
        private bool isReloading;
        private bool isAds;
        private LineRenderer tracerLine;

        public WeaponSpec ActiveWeapon => weapons[activeIndex];
        public int CurrentAmmo => currentAmmo[activeIndex];
        public int ReserveAmmo => reserveAmmo[activeIndex];
        public int ActiveIndex => activeIndex;
        public bool IsReloading => isReloading;
        public bool IsAds => isAds;

        public event Action OnWeaponChanged;
        public event Action<bool> OnHitConfirmed; // true = headshot

        private void Awake()
        {
            weapons = new[]
            {
                WeaponSpec.CreatePreset(WeaponType.Rifle),
                WeaponSpec.CreatePreset(WeaponType.Shotgun),
                WeaponSpec.CreatePreset(WeaponType.Sniper),
                WeaponSpec.CreatePreset(WeaponType.SMG),
                WeaponSpec.CreatePreset(WeaponType.Pistol)
            };
            currentAmmo = new int[weapons.Length];
            reserveAmmo = new int[weapons.Length];
            for (int i = 0; i < weapons.Length; i++)
            {
                currentAmmo[i] = weapons[i].magSize;
                reserveAmmo[i] = weapons[i].reserveAmmo;
            }

            CreateTracer();
        }

        public void SetReferences(Camera cam, Transform muzzle)
        {
            aimCamera = cam;
            muzzlePoint = muzzle;
        }

        private void CreateTracer()
        {
            var go = new GameObject("BulletTracer");
            go.transform.SetParent(transform);
            tracerLine = go.AddComponent<LineRenderer>();
            tracerLine.positionCount = 2;
            tracerLine.startWidth = 0.03f;
            tracerLine.endWidth = 0.01f;
            tracerLine.material = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default"));
            tracerLine.material.color = new Color(1f, 0.85f, 0.45f, 1f);
            tracerLine.enabled = false;
        }

        public void SetAds(bool ads)
        {
            isAds = ads;
        }

        public void SwitchWeapon(int index)
        {
            if (index < 0 || index >= weapons.Length || index == activeIndex) return;
            StopAllCoroutines();
            isReloading = false;
            activeIndex = index;
            OnWeaponChanged?.Invoke();
        }

        public void CycleWeapon()
        {
            SwitchWeapon((activeIndex + 1) % weapons.Length);
        }

        public void TryReload()
        {
            if (isReloading) return;
            if (currentAmmo[activeIndex] >= ActiveWeapon.magSize || reserveAmmo[activeIndex] <= 0) return;
            StartCoroutine(ReloadRoutine());
        }

        private IEnumerator ReloadRoutine()
        {
            isReloading = true;
            OnWeaponChanged?.Invoke();
            yield return new WaitForSeconds(ActiveWeapon.reloadTime);

            int needed = ActiveWeapon.magSize - currentAmmo[activeIndex];
            int take = Mathf.Min(needed, reserveAmmo[activeIndex]);
            currentAmmo[activeIndex] += take;
            reserveAmmo[activeIndex] -= take;
            isReloading = false;
            OnWeaponChanged?.Invoke();
        }

        public bool TryFire(Player.ThirdPersonCamera tpsCam)
        {
            if (isReloading || Time.time < nextFireTime || aimCamera == null) return false;
            if (currentAmmo[activeIndex] <= 0)
            {
                TryReload();
                return false;
            }

            WeaponSpec spec = ActiveWeapon;
            nextFireTime = Time.time + (1f / spec.fireRate);
            currentAmmo[activeIndex]--;

            Vector3 origin = aimCamera.transform.position;
            Vector3 tracerStart = muzzlePoint != null ? muzzlePoint.position : origin + aimCamera.transform.forward * 1.0f;
            float spread = isAds ? spec.adsSpreadDegrees : spec.spreadDegrees;
            bool hitAny = false;
            bool hitHead = false;
            Vector3 lastEnd = origin + aimCamera.transform.forward * spec.range;

            for (int p = 0; p < spec.pellets; p++)
            {
                Vector3 dir = ApplySpread(aimCamera.transform.forward, spread);
                if (Physics.Raycast(origin, dir, out RaycastHit hit, spec.range, hitMask, QueryTriggerInteraction.Ignore))
                {
                    lastEnd = hit.point;
                    if (hit.collider.transform.root != transform.root)
                    {
                        var targetHealth = hit.collider.GetComponentInParent<HealthSystem>();
                        if (targetHealth != null && targetHealth.IsAlive)
                        {
                            bool isHead = hit.collider.CompareTag("Head") ||
                                          hit.collider.name.IndexOf("Head", StringComparison.OrdinalIgnoreCase) >= 0;
                            float dmg = isHead ? spec.damage * spec.headshotMultiplier : spec.damage;
                            targetHealth.TakeDamage(dmg, isHead, gameObject);
                            hitAny = true;
                            if (isHead) hitHead = true;
                        }
                    }
                }
            }

            if (tpsCam != null) tpsCam.AddRecoil(spec.recoilKick);
            if (hitAny) OnHitConfirmed?.Invoke(hitHead);

            StartCoroutine(ShowTracer(tracerStart, lastEnd));
            OnWeaponChanged?.Invoke();
            return true;
        }

        private static Vector3 ApplySpread(Vector3 forward, float spreadDeg)
        {
            float rad = spreadDeg * Mathf.Deg2Rad;
            Vector2 rnd = UnityEngine.Random.insideUnitCircle * Mathf.Tan(rad);
            Quaternion q = Quaternion.LookRotation(forward);
            return (q * new Vector3(rnd.x, rnd.y, 1f)).normalized;
        }

        private IEnumerator ShowTracer(Vector3 start, Vector3 end)
        {
            tracerLine.SetPosition(0, start);
            tracerLine.SetPosition(1, end);
            tracerLine.enabled = true;
            yield return new WaitForSeconds(0.045f);
            tracerLine.enabled = false;
        }
    }
}
