using System;
using UnityEngine;

namespace AngkorRoyale.Combat
{
    public enum WeaponType
    {
        Rifle,
        SMG,
        Shotgun,
        Sniper,
        Pistol
    }

    [Serializable]
    public sealed class WeaponSpec
    {
        public string name;
        public WeaponType type;
        public float damage = 26f;
        public float headshotMultiplier = 2.2f;
        public float fireRate = 8.5f; // shots per second
        public int magSize = 30;
        public int reserveAmmo = 120;
        public float reloadTime = 1.6f;
        public float range = 140f;
        public float spreadDegrees = 1.6f;
        public float adsSpreadDegrees = 0.45f;
        public int pellets = 1;
        public float recoilKick = 1.1f;
        public float adsFov = 42f;
        public bool automatic = true;

        public static WeaponSpec CreatePreset(WeaponType type)
        {
            return type switch
            {
                WeaponType.Rifle => new WeaponSpec
                {
                    name = "AK-Angkor AR",
                    type = WeaponType.Rifle,
                    damage = 28f,
                    headshotMultiplier = 2.3f,
                    fireRate = 8.5f,
                    magSize = 30,
                    reserveAmmo = 150,
                    reloadTime = 1.6f,
                    range = 160f,
                    spreadDegrees = 1.6f,
                    adsSpreadDegrees = 0.4f,
                    pellets = 1,
                    recoilKick = 1.1f,
                    adsFov = 42f,
                    automatic = true
                },
                WeaponType.SMG => new WeaponSpec
                {
                    name = "MP-Tonle SMG",
                    type = WeaponType.SMG,
                    damage = 19f,
                    headshotMultiplier = 2.0f,
                    fireRate = 13.5f,
                    magSize = 35,
                    reserveAmmo = 175,
                    reloadTime = 1.3f,
                    range = 90f,
                    spreadDegrees = 2.4f,
                    adsSpreadDegrees = 0.9f,
                    pellets = 1,
                    recoilKick = 0.7f,
                    adsFov = 46f,
                    automatic = true
                },
                WeaponType.Shotgun => new WeaponSpec
                {
                    name = "M1014 Shotgun",
                    type = WeaponType.Shotgun,
                    damage = 15f,
                    headshotMultiplier = 1.8f,
                    fireRate = 1.4f,
                    magSize = 6,
                    reserveAmmo = 30,
                    reloadTime = 2.0f,
                    range = 38f,
                    spreadDegrees = 6.0f,
                    adsSpreadDegrees = 4.2f,
                    pellets = 7,
                    recoilKick = 3.2f,
                    adsFov = 50f,
                    automatic = false
                },
                WeaponType.Sniper => new WeaponSpec
                {
                    name = "AWM Sniper",
                    type = WeaponType.Sniper,
                    damage = 95f,
                    headshotMultiplier = 2.6f,
                    fireRate = 0.85f,
                    magSize = 5,
                    reserveAmmo = 25,
                    reloadTime = 2.3f,
                    range = 280f,
                    spreadDegrees = 0.4f,
                    adsSpreadDegrees = 0.05f,
                    pellets = 1,
                    recoilKick = 4.0f,
                    adsFov = 22f,
                    automatic = false
                },
                _ => new WeaponSpec
                {
                    name = "Desert Pistol",
                    type = WeaponType.Pistol,
                    damage = 22f,
                    headshotMultiplier = 2.1f,
                    fireRate = 4.5f,
                    magSize = 12,
                    reserveAmmo = 60,
                    reloadTime = 1.1f,
                    range = 75f,
                    spreadDegrees = 1.8f,
                    adsSpreadDegrees = 0.6f,
                    pellets = 1,
                    recoilKick = 1.4f,
                    adsFov = 48f,
                    automatic = false
                }
            };
        }
    }
}
