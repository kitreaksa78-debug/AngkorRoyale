using System;
using UnityEngine;

namespace AngkorRoyale.Combat
{
    /// <summary>
    /// Tracks HP, Armor vest absorption, medkit healing, and elimination callbacks.
    /// </summary>
    public sealed class HealthSystem : MonoBehaviour
    {
        [SerializeField] private float maxHealth = 100f;
        [SerializeField] private float maxArmor = 100f;
        [SerializeField] private float startingArmor = 50f;
        [SerializeField] private bool isPlayer;
        [SerializeField] private int medkits = 2;

        public float Health { get; private set; }
        public float MaxHealth => maxHealth;
        public float Armor { get; private set; }
        public float MaxArmor => maxArmor;
        public int Medkits => medkits;
        public bool IsAlive => Health > 0f;
        public bool IsPlayer => isPlayer;

        public event Action<float, float, float, float> OnHealthChanged; // hp, maxHp, armor, maxArmor
        public event Action<float, bool> OnDamaged; // amount, isHeadshot
        public event Action<GameObject> OnEliminated;

        private void Awake()
        {
            Health = maxHealth;
            Armor = Mathf.Clamp(startingArmor, 0f, maxArmor);
        }

        private void Start()
        {
            OnHealthChanged?.Invoke(Health, maxHealth, Armor, maxArmor);
        }

        public void Configure(bool player, float hp = 100f, float armor = 50f)
        {
            isPlayer = player;
            maxHealth = hp;
            Health = hp;
            Armor = Mathf.Clamp(armor, 0f, maxArmor);
            OnHealthChanged?.Invoke(Health, maxHealth, Armor, maxArmor);
        }

        public void TakeDamage(float rawDamage, bool isHeadshot, GameObject attacker, bool ignoreArmor = false)
        {
            if (!IsAlive || rawDamage <= 0f) return;

            float remaining = rawDamage;
            if (!ignoreArmor && !isHeadshot && Armor > 0f)
            {
                float absorbed = Mathf.Min(Armor, remaining * 0.45f);
                Armor -= absorbed;
                remaining -= absorbed;
            }

            Health = Mathf.Max(0f, Health - remaining);
            OnHealthChanged?.Invoke(Health, maxHealth, Armor, maxArmor);
            OnDamaged?.Invoke(remaining, isHeadshot);

            if (Health <= 0f)
            {
                OnEliminated?.Invoke(attacker);
                if (Core.GameManager.Instance != null)
                {
                    bool killedByPlayer = attacker != null && attacker.TryGetComponent<HealthSystem>(out var hs) && hs.IsPlayer;
                    Core.GameManager.Instance.RegisterElimination(isPlayer, killedByPlayer);
                }
            }
        }

        public bool UseMedkit()
        {
            if (!IsAlive || medkits <= 0 || Health >= maxHealth) return false;
            medkits--;
            Health = Mathf.Min(maxHealth, Health + 65f);
            OnHealthChanged?.Invoke(Health, maxHealth, Armor, maxArmor);
            return true;
        }

        public void AddMedkit(int count = 1)
        {
            medkits += Mathf.Max(0, count);
            OnHealthChanged?.Invoke(Health, maxHealth, Armor, maxArmor);
        }

        public void RepairArmor(float amount)
        {
            Armor = Mathf.Min(maxArmor, Armor + Mathf.Max(0f, amount));
            OnHealthChanged?.Invoke(Health, maxHealth, Armor, maxArmor);
        }
    }
}
