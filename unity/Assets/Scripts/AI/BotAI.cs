using AngkorRoyale.Combat;
using AngkorRoyale.Core;
using UnityEngine;

namespace AngkorRoyale.AI
{
    /// <summary>
    /// Lightweight Battle Royale enemy bot AI: patrols, moves into safe zone, chases, strafes, and fires bursts.
    /// </summary>
    [RequireComponent(typeof(HealthSystem))]
    public sealed class BotAI : MonoBehaviour
    {
        [SerializeField] private float moveSpeed = 4.2f;
        [SerializeField] private float sightRange = 65f;
        [SerializeField] private float attackRange = 45f;
        [SerializeField] private float fireInterval = 0.65f;
        [SerializeField] private float botDamage = 9f;
        [SerializeField] private Transform targetPlayer;

        private HealthSystem health;
        private Vector3 wanderPoint;
        private float nextWanderTime;
        private float nextFireTime;
        private float strafeSign = 1f;
        private float nextStrafeFlip;

        private void Awake()
        {
            health = GetComponent<HealthSystem>();
            health.OnEliminated += HandleEliminated;
            PickNewWanderPoint();
        }

        public void SetTarget(Transform player) => targetPlayer = player;

        private void Update()
        {
            if (!health.IsAlive) return;
            if (GameManager.Instance != null && GameManager.Instance.State != MatchState.Playing) return;

            if (targetPlayer == null)
            {
                GameObject p = GameObject.FindGameObjectWithTag("Player");
                if (p != null) targetPlayer = p.transform;
            }

            Vector3 targetPos = wanderPoint;
            bool seesPlayer = false;

            // Prioritize returning inside the shrinking safe zone.
            if (SafeZoneController.Instance != null && !SafeZoneController.Instance.IsInside(transform.position))
            {
                targetPos = SafeZoneController.Instance.Center;
            }
            else if (targetPlayer != null && targetPlayer.TryGetComponent<HealthSystem>(out var playerHp) && playerHp.IsAlive)
            {
                float dist = Vector3.Distance(transform.position, targetPlayer.position);
                if (dist <= sightRange && HasLineOfSight(targetPlayer))
                {
                    seesPlayer = true;
                    Vector3 toPlayer = targetPlayer.position - transform.position;
                    toPlayer.y = 0f;
                    transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(toPlayer), Time.deltaTime * 8f);

                    if (Time.time > nextStrafeFlip)
                    {
                        strafeSign = Random.value > 0.5f ? 1f : -1f;
                        nextStrafeFlip = Time.time + Random.Range(1.2f, 2.5f);
                    }

                    Vector3 strafe = Vector3.Cross(Vector3.up, toPlayer.normalized) * strafeSign;
                    if (dist > attackRange * 0.7f)
                        MoveToward(transform.position + toPlayer.normalized + strafe * 0.5f);
                    else
                        MoveToward(transform.position + strafe);

                    if (dist <= attackRange && Time.time >= nextFireTime)
                    {
                        nextFireTime = Time.time + fireInterval * Random.Range(0.75f, 1.35f);
                        ShootAt(playerHp);
                    }
                    return;
                }
            }

            if (!seesPlayer)
            {
                if (Time.time >= nextWanderTime || Vector3.Distance(transform.position, targetPos) < 3f)
                {
                    PickNewWanderPoint();
                }
                MoveToward(targetPos);
            }
        }

        private bool HasLineOfSight(Transform t)
        {
            Vector3 start = transform.position + Vector3.up * 1.4f;
            Vector3 end = t.position + Vector3.up * 1.3f;
            Vector3 dir = end - start;
            if (Physics.Raycast(start, dir.normalized, out RaycastHit hit, dir.magnitude, ~0, QueryTriggerInteraction.Ignore))
            {
                return hit.transform.root == t.root;
            }
            return true;
        }

        private void MoveToward(Vector3 destination)
        {
            Vector3 delta = destination - transform.position;
            delta.y = 0f;
            if (delta.sqrMagnitude < 0.05f) return;

            Vector3 dir = delta.normalized;
            transform.position += dir * (moveSpeed * Time.deltaTime);
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), Time.deltaTime * 6f);
        }

        private void ShootAt(HealthSystem playerHp)
        {
            // Balanced mobile accuracy so fights feel exciting and fair.
            if (Random.value <= 0.55f)
            {
                playerHp.TakeDamage(botDamage, false, gameObject);
            }
        }

        private void PickNewWanderPoint()
        {
            Vector3 center = SafeZoneController.Instance != null ? SafeZoneController.Instance.Center : Vector3.zero;
            float radius = SafeZoneController.Instance != null ? SafeZoneController.Instance.CurrentRadius * 0.75f : 55f;
            Vector2 rnd = Random.insideUnitCircle * radius;
            wanderPoint = new Vector3(center.x + rnd.x, transform.position.y, center.z + rnd.y);
            nextWanderTime = Time.time + Random.Range(4f, 9f);
        }

        private void HandleEliminated(GameObject killer)
        {
            // Reward the player with armor repair + medkit chance on elimination.
            if (killer != null && killer.TryGetComponent<HealthSystem>(out var hs) && hs.IsPlayer)
            {
                hs.RepairArmor(18f);
                if (Random.value < 0.4f) hs.AddMedkit(1);
            }
            Destroy(gameObject, 0.35f);
        }
    }
}
