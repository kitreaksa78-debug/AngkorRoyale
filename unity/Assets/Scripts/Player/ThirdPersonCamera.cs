using UnityEngine;

namespace AngkorRoyale.Player
{
    /// <summary>
    /// Free Fire-style over-the-shoulder TPS camera with ADS zoom, wall collision, and recoil kick.
    /// </summary>
    public sealed class ThirdPersonCamera : MonoBehaviour
    {
        [SerializeField] private Transform target;
        [SerializeField] private Vector3 normalOffset = new Vector3(0.75f, 1.85f, -4.1f);
        [SerializeField] private Vector3 adsOffset = new Vector3(0.65f, 1.72f, -1.75f);
        [SerializeField] private float normalFov = 64f;
        [SerializeField] private float adsFov = 42f;
        [SerializeField] private float minPitch = -42f;
        [SerializeField] private float maxPitch = 62f;
        [SerializeField] private float lookSensitivity = 0.22f;
        [SerializeField] private float smoothSpeed = 14f;
        [SerializeField] private LayerMask collisionMask = ~0;

        private Camera cam;
        private float yaw;
        private float pitch = 10f;
        private float recoilPitch;
        private bool isAds;

        public float Yaw => yaw;

        private void Awake()
        {
            cam = GetComponent<Camera>();
            if (target != null) yaw = target.eulerAngles.y;
        }

        public void SetTarget(Transform t)
        {
            target = t;
            if (t != null) yaw = t.eulerAngles.y;
        }

        public void SetAds(bool ads, float targetAdsFov = 42f)
        {
            isAds = ads;
            adsFov = targetAdsFov;
        }

        public void AddLookDelta(Vector2 delta)
        {
            yaw += delta.x * lookSensitivity;
            pitch = Mathf.Clamp(pitch - delta.y * lookSensitivity, minPitch, maxPitch);
        }

        public void AddRecoil(float kickDegrees)
        {
            recoilPitch += kickDegrees * 0.65f;
            yaw += Random.Range(-kickDegrees * 0.18f, kickDegrees * 0.18f);
        }

        private void LateUpdate()
        {
            if (target == null) return;

            recoilPitch = Mathf.Lerp(recoilPitch, 0f, Time.deltaTime * 10f);
            float effectivePitch = Mathf.Clamp(pitch - recoilPitch, minPitch, maxPitch);
            Quaternion rot = Quaternion.Euler(effectivePitch, yaw, 0f);

            Vector3 desiredLocalOffset = isAds ? adsOffset : normalOffset;
            Vector3 pivot = target.position + Vector3.up * desiredLocalOffset.y + rot * new Vector3(desiredLocalOffset.x, 0f, 0f);
            Vector3 desiredPos = pivot + rot * new Vector3(0f, 0f, desiredLocalOffset.z);

            Vector3 dir = desiredPos - pivot;
            float dist = dir.magnitude;
            if (dist > 0.05f && Physics.SphereCast(pivot, 0.22f, dir.normalized, out RaycastHit hit, dist, collisionMask, QueryTriggerInteraction.Ignore))
            {
                if (hit.collider.transform.root != target.root)
                {
                    desiredPos = hit.point + hit.normal * 0.24f;
                }
            }

            transform.position = Vector3.Lerp(transform.position, desiredPos, Time.deltaTime * smoothSpeed);
            transform.rotation = rot;

            if (cam != null)
            {
                float targetFov = isAds ? adsFov : normalFov;
                cam.fieldOfView = Mathf.Lerp(cam.fieldOfView, targetFov, Time.deltaTime * 12f);
            }
        }
    }
}
