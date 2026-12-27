using AngkorRoyale.Combat;
using UnityEngine;

namespace AngkorRoyale.Player
{
    /// <summary>
    /// Handles player movement (mobile virtual joystick + PC keyboard fallback), jumping, crouching, and firing.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public sealed class ThirdPersonShooterController : MonoBehaviour
    {
        [SerializeField] private float walkSpeed = 5.5f;
        [SerializeField] private float sprintSpeed = 8.4f;
        [SerializeField] private float crouchSpeed = 3.2f;
        [SerializeField] private float jumpHeight = 1.45f;
        [SerializeField] private float gravity = -20f;
        [SerializeField] private ThirdPersonCamera tpsCamera;
        [SerializeField] private WeaponSystem weaponSystem;
        [SerializeField] private HealthSystem healthSystem;

        private CharacterController controller;
        private Vector3 velocity;
        private Vector2 touchMoveInput;
        private bool isCrouching;
        private bool isFiringHeld;
        private float standingHeight = 1.8f;

        public Vector2 MoveInput => touchMoveInput;
        public bool IsCrouching => isCrouching;

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
            standingHeight = controller.height;
            if (weaponSystem == null) weaponSystem = GetComponent<WeaponSystem>();
            if (healthSystem == null) healthSystem = GetComponent<HealthSystem>();
        }

        public void SetReferences(ThirdPersonCamera cam, WeaponSystem ws, HealthSystem hs)
        {
            tpsCamera = cam;
            weaponSystem = ws;
            healthSystem = hs;
        }

        public void SetTouchMove(Vector2 input) => touchMoveInput = Vector2.ClampMagnitude(input, 1f);
        public void SetFiringHeld(bool firing) => isFiringHeld = firing;

        public void Jump()
        {
            if (controller.isGrounded && (healthSystem == null || healthSystem.IsAlive))
            {
                velocity.y = Mathf.Sqrt(jumpHeight * -2f * gravity);
            }
        }

        public void ToggleCrouch()
        {
            isCrouching = !isCrouching;
            controller.height = isCrouching ? standingHeight * 0.62f : standingHeight;
            controller.center = new Vector3(0f, controller.height * 0.5f, 0f);
        }

        public void ToggleAds()
        {
            if (weaponSystem == null || tpsCamera == null) return;
            bool next = !weaponSystem.IsAds;
            weaponSystem.SetAds(next);
            tpsCamera.SetAds(next, weaponSystem.ActiveWeapon.adsFov);
        }

        public void Reload() => weaponSystem?.TryReload();
        public void UseMedkit() => healthSystem?.UseMedkit();
        public void NextWeapon() => weaponSystem?.CycleWeapon();

        private void Update()
        {
            if (healthSystem != null && !healthSystem.IsAlive) return;
            if (Core.GameManager.Instance != null && Core.GameManager.Instance.State != Core.MatchState.Playing) return;

            // Combine mobile virtual joystick with keyboard input for easy testing in Unity Editor.
            Vector2 move = touchMoveInput;
            if (move.sqrMagnitude < 0.01f)
            {
                move = new Vector2(Input.GetAxisRaw("Horizontal"), Input.GetAxisRaw("Vertical"));
                if (move.sqrMagnitude > 1f) move.Normalize();
            }

            // Mouse look fallback inside Editor when not holding UI.
            if (!Application.isMobilePlatform && Input.GetMouseButton(1))
            {
                tpsCamera?.AddLookDelta(new Vector2(Input.GetAxis("Mouse X") * 8f, Input.GetAxis("Mouse Y") * 8f));
            }
            if (!Application.isMobilePlatform && Input.GetKeyDown(KeyCode.Space)) Jump();
            if (!Application.isMobilePlatform && Input.GetKeyDown(KeyCode.C)) ToggleCrouch();
            if (!Application.isMobilePlatform && Input.GetKeyDown(KeyCode.R)) Reload();
            if (!Application.isMobilePlatform && Input.GetKeyDown(KeyCode.Q)) NextWeapon();
            if (!Application.isMobilePlatform && Input.GetKeyDown(KeyCode.H)) UseMedkit();

            float camYaw = tpsCamera != null ? tpsCamera.Yaw : transform.eulerAngles.y;
            Quaternion yawRot = Quaternion.Euler(0f, camYaw, 0f);
            Vector3 moveDir = yawRot * new Vector3(move.x, 0f, move.y);

            bool sprinting = move.y > 0.7f && !isCrouching && (weaponSystem == null || !weaponSystem.IsAds);
            float speed = isCrouching ? crouchSpeed : (sprinting ? sprintSpeed : walkSpeed);

            if (moveDir.sqrMagnitude > 0.01f)
            {
                transform.rotation = Quaternion.Slerp(transform.rotation, yawRot, Time.deltaTime * 14f);
            }
            else if (weaponSystem != null && weaponSystem.IsAds)
            {
                transform.rotation = Quaternion.Slerp(transform.rotation, yawRot, Time.deltaTime * 18f);
            }

            if (controller.isGrounded && velocity.y < 0f)
            {
                velocity.y = -2f;
            }
            velocity.y += gravity * Time.deltaTime;

            Vector3 finalMove = moveDir * speed + Vector3.up * velocity.y;
            controller.Move(finalMove * Time.deltaTime);

            bool fireInput = isFiringHeld || (!Application.isMobilePlatform && Input.GetMouseButton(0));
            if (fireInput && weaponSystem != null)
            {
                transform.rotation = Quaternion.Slerp(transform.rotation, yawRot, Time.deltaTime * 20f);
                weaponSystem.TryFire(tpsCamera);
            }
        }
    }
}
