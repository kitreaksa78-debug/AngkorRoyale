using AngkorRoyale.Combat;
using AngkorRoyale.Core;
using AngkorRoyale.Player;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace AngkorRoyale.UI
{
    /// <summary>
    /// Auto-builds a responsive Free Fire-style mobile touch HUD with zero missing prefab dependencies.
    /// </summary>
    public sealed class MobileHUDController : MonoBehaviour
    {
        private ThirdPersonShooterController player;
        private ThirdPersonCamera tpsCamera;
        private WeaponSystem weapons;
        private HealthSystem health;

        private Text aliveText;
        private Text killsText;
        private Text zoneText;
        private Text weaponText;
        private Text medkitText;
        private Text resultTitle;
        private Image hpFill;
        private Image armorFill;
        private Image hitMarker;
        private GameObject endPanel;
        private RectTransform joystickKnob;
        private float hitMarkerTimer;

        public void Bind(ThirdPersonShooterController p, ThirdPersonCamera cam, WeaponSystem ws, HealthSystem hs)
        {
            player = p;
            tpsCamera = cam;
            weapons = ws;
            health = hs;

            BuildCanvas();

            if (health != null) health.OnHealthChanged += UpdateHealth;
            if (weapons != null)
            {
                weapons.OnWeaponChanged += UpdateWeapon;
                weapons.OnHitConfirmed += ShowHitMarker;
            }
            if (GameManager.Instance != null)
            {
                GameManager.Instance.OnStatsChanged += UpdateStats;
                GameManager.Instance.OnMatchEnded += ShowEndScreen;
            }
            if (SafeZoneController.Instance != null)
            {
                SafeZoneController.Instance.OnZoneUpdated += UpdateZone;
            }

            UpdateStats();
            UpdateWeapon();
            if (health != null) UpdateHealth(health.Health, health.MaxHealth, health.Armor, health.MaxArmor);
        }

        private void OnDestroy()
        {
            if (health != null) health.OnHealthChanged -= UpdateHealth;
            if (weapons != null)
            {
                weapons.OnWeaponChanged -= UpdateWeapon;
                weapons.OnHitConfirmed -= ShowHitMarker;
            }
            if (GameManager.Instance != null)
            {
                GameManager.Instance.OnStatsChanged -= UpdateStats;
                GameManager.Instance.OnMatchEnded -= ShowEndScreen;
            }
            if (SafeZoneController.Instance != null)
            {
                SafeZoneController.Instance.OnZoneUpdated -= UpdateZone;
            }
        }

        private void Update()
        {
            if (hitMarker != null && hitMarkerTimer > 0f)
            {
                hitMarkerTimer -= Time.deltaTime;
                if (hitMarkerTimer <= 0f) hitMarker.enabled = false;
            }
        }

        private void UpdateStats()
        {
            if (GameManager.Instance == null) return;
            if (aliveText != null) aliveText.text = $"ALIVE  {GameManager.Instance.AliveCount}";
            if (killsText != null) killsText.text = $"KILLS  {GameManager.Instance.PlayerKills}";
        }

        private void UpdateZone(float countdown, bool shrinking)
        {
            if (zoneText == null) return;
            zoneText.text = shrinking ? "ZONE SHRINKING!" : $"ZONE  {Mathf.CeilToInt(countdown)}s";
            zoneText.color = shrinking ? new Color(1f, 0.42f, 0.35f) : new Color(0.65f, 0.85f, 1f);
        }

        private void UpdateHealth(float hp, float maxHp, float armor, float maxArmor)
        {
            if (hpFill != null) hpFill.fillAmount = maxHp > 0f ? hp / maxHp : 0f;
            if (armorFill != null) armorFill.fillAmount = maxArmor > 0f ? armor / maxArmor : 0f;
            if (medkitText != null && health != null) medkitText.text = $"MED ({health.Medkits})";
        }

        private void UpdateWeapon()
        {
            if (weapons == null || weaponText == null) return;
            string status = weapons.IsReloading ? "RELOADING..." : $"{weapons.CurrentAmmo} / {weapons.ReserveAmmo}";
            weaponText.text = $"{weapons.ActiveWeapon.name}\n{status}";
        }

        private void ShowHitMarker(bool headshot)
        {
            if (hitMarker == null) return;
            hitMarker.enabled = true;
            hitMarker.color = headshot ? new Color(1f, 0.2f, 0.2f, 0.95f) : new Color(1f, 1f, 1f, 0.9f);
            hitMarkerTimer = 0.14f;
        }

        private void ShowEndScreen(MatchState result)
        {
            if (endPanel == null) return;
            endPanel.SetActive(true);
            if (resultTitle != null)
            {
                resultTitle.text = result == MatchState.Victory ? "BOOYAH! VICTORY" : "ELIMINATED";
                resultTitle.color = result == MatchState.Victory ? new Color(1f, 0.82f, 0.25f) : new Color(1f, 0.35f, 0.3f);
            }
        }

        private void BuildCanvas()
        {
            if (FindFirstObjectByType<EventSystem>() == null)
            {
                var es = new GameObject("EventSystem");
                es.AddComponent<EventSystem>();
                es.AddComponent<StandaloneInputModule>();
            }

            var canvasGo = new GameObject("HUDCanvas");
            var canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            var scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920, 1080);
            scaler.matchWidthOrHeight = 0.5f;
            canvasGo.AddComponent<GraphicRaycaster>();
            Transform root = canvasGo.transform;

            Font font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");

            // Right-side invisible touch aim pad (behind buttons).
            var aimPad = CreatePanel(root, "AimPad", new Vector2(0.45f, 0f), new Vector2(1f, 1f), new Color(0, 0, 0, 0));
            var dragHandler = aimPad.gameObject.AddComponent<AimDragArea>();
            dragHandler.Init(tpsCamera);

            // Center Crosshair + Hitmarker
            CreatePanel(root, "Crosshair", new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Color(1, 1, 1, 0.85f), new Vector2(8, 8));
            var hmImg = CreatePanel(root, "HitMarker", new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Color(1, 0.2f, 0.2f, 0.9f), new Vector2(28, 28));
            hmImg.enabled = false;
            hitMarker = hmImg;

            // Top-right Stats (Alive, Kills, Zone)
            aliveText = CreateText(root, "AliveText", "ALIVE  12", font, 28, TextAnchor.MiddleRight,
                new Vector2(1, 1), new Vector2(-36, -38), new Vector2(260, 44), Color.white);
            killsText = CreateText(root, "KillsText", "KILLS  0", font, 28, TextAnchor.MiddleRight,
                new Vector2(1, 1), new Vector2(-36, -84), new Vector2(260, 44), new Color(1f, 0.85f, 0.3f));
            zoneText = CreateText(root, "ZoneText", "ZONE  18s", font, 24, TextAnchor.MiddleCenter,
                new Vector2(0.5f, 1), new Vector2(0, -40), new Vector2(340, 44), new Color(0.65f, 0.85f, 1f));

            // Bottom-center HP & Armor bars + Weapon readout
            var hpBg = CreatePanel(root, "HPBg", new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Color(0, 0, 0, 0.55f), new Vector2(420, 26), new Vector2(0, 48));
            hpFill = CreateFill(hpBg.transform, "HPFill", new Color(0.22f, 0.88f, 0.38f));
            var armorBg = CreatePanel(root, "ArmorBg", new Vector2(0.5f, 0), new Vector2(0.5f, 0), new Color(0, 0, 0, 0.55f), new Vector2(420, 14), new Vector2(0, 74));
            armorFill = CreateFill(armorBg.transform, "ArmorFill", new Color(0.28f, 0.65f, 1f));
            weaponText = CreateText(root, "WeaponText", "AK-Angkor AR\n30 / 150", font, 22, TextAnchor.MiddleCenter,
                new Vector2(0.5f, 0), new Vector2(0, 118), new Vector2(360, 66), Color.white);

            // Bottom-left Virtual Joystick
            var joyBase = CreatePanel(root, "JoystickBase", new Vector2(0, 0), new Vector2(0, 0), new Color(1, 1, 1, 0.16f), new Vector2(220, 220), new Vector2(180, 175));
            var knobImg = CreatePanel(joyBase.transform, "JoystickKnob", new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Color(1, 1, 1, 0.55f), new Vector2(90, 90));
            joystickKnob = knobImg.rectTransform;
            var joy = joyBase.gameObject.AddComponent<VirtualJoystick>();
            joy.Init(player, joyBase.rectTransform, joystickKnob);

            // Bottom-right Action Buttons
            CreateHoldButton(root, "FIRE", font, new Vector2(-170, 175), new Vector2(150, 150), new Color(0.95f, 0.28f, 0.18f, 0.85f),
                () => player?.SetFiringHeld(true), () => player?.SetFiringHeld(false));
            CreateClickButton(root, "SCOPE", font, new Vector2(-330, 250), new Vector2(105, 105), new Color(0.18f, 0.18f, 0.2f, 0.78f),
                () => player?.ToggleAds());
            CreateClickButton(root, "JUMP", font, new Vector2(-325, 120), new Vector2(100, 100), new Color(0.18f, 0.18f, 0.2f, 0.78f),
                () => player?.Jump());
            CreateClickButton(root, "CROUCH", font, new Vector2(-150, 340), new Vector2(95, 95), new Color(0.18f, 0.18f, 0.2f, 0.78f),
                () => player?.ToggleCrouch());
            CreateClickButton(root, "RELOAD", font, new Vector2(-445, 170), new Vector2(96, 96), new Color(0.25f, 0.25f, 0.28f, 0.78f),
                () => player?.Reload());
            CreateClickButton(root, "GUN", font, new Vector2(-240, 360), new Vector2(105, 72), new Color(0.88f, 0.62f, 0.16f, 0.82f),
                () => player?.NextWeapon());
            var medBtn = CreateClickButton(root, "MED (2)", font, new Vector2(0, 0), new Vector2(130, 62), new Color(0.18f, 0.68f, 0.35f, 0.82f),
                () => player?.UseMedkit(), new Vector2(140, 340));
            medkitText = medBtn.GetComponentInChildren<Text>();

            // Victory / Defeat End Panel
            endPanel = CreatePanel(root, "EndPanel", Vector2.zero, Vector2.one, new Color(0, 0, 0, 0.78f)).gameObject;
            resultTitle = CreateText(endPanel.transform, "ResultTitle", "BOOYAH! VICTORY", font, 64, TextAnchor.MiddleCenter,
                new Vector2(0.5f, 0.5f), new Vector2(0, 90), new Vector2(900, 110), new Color(1f, 0.82f, 0.25f));
            var restartBtn = CreateClickButton(endPanel.transform, "PLAY AGAIN", font, new Vector2(0, -60), new Vector2(320, 86),
                new Color(0.95f, 0.58f, 0.12f, 1f), () => GameManager.Instance?.RestartMatch(), new Vector2(0.5f, 0.5f), true);
            restartBtn.GetComponent<RectTransform>().anchorMin = new Vector2(0.5f, 0.5f);
            restartBtn.GetComponent<RectTransform>().anchorMax = new Vector2(0.5f, 0.5f);
            endPanel.SetActive(false);
        }

        private static Image CreatePanel(Transform parent, string name, Vector2 min, Vector2 max, Color color, Vector2? size = null, Vector2? anchoredPos = null)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var img = go.AddComponent<Image>();
            img.color = color;
            var rt = img.rectTransform;
            rt.anchorMin = min;
            rt.anchorMax = max;
            if (size.HasValue) rt.sizeDelta = size.Value;
            else rt.sizeDelta = Vector2.zero;
            if (anchoredPos.HasValue) rt.anchoredPosition = anchoredPos.Value;
            return img;
        }

        private static Image CreateFill(Transform parent, string name, Color color)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var img = go.AddComponent<Image>();
            img.color = color;
            img.type = Image.Type.Filled;
            img.fillMethod = Image.FillMethod.Horizontal;
            img.fillAmount = 1f;
            var rt = img.rectTransform;
            rt.anchorMin = Vector2.zero;
            rt.anchorMax = Vector2.one;
            rt.offsetMin = new Vector2(2, 2);
            rt.offsetMax = new Vector2(-2, -2);
            return img;
        }

        private static Text CreateText(Transform parent, string name, string text, Font font, int size, TextAnchor align,
            Vector2 anchor, Vector2 pos, Vector2 rectSize, Color color)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            var t = go.AddComponent<Text>();
            t.text = text;
            t.font = font;
            t.fontSize = size;
            t.alignment = align;
            t.color = color;
            var rt = t.rectTransform;
            rt.anchorMin = anchor;
            rt.anchorMax = anchor;
            rt.pivot = anchor;
            rt.anchoredPosition = pos;
            rt.sizeDelta = rectSize;
            return t;
        }

        private static Button CreateClickButton(Transform parent, string label, Font font, Vector2 pos, Vector2 size, Color bg,
            System.Action onClick, Vector2? customAnchor = null, bool centered = false)
        {
            Vector2 anchor = centered ? new Vector2(0.5f, 0.5f) : (customAnchor.HasValue ? Vector2.zero : new Vector2(1, 0));
            Vector2 finalPos = customAnchor.HasValue && !centered ? customAnchor.Value : pos;
            var img = CreatePanel(parent, "Btn_" + label, anchor, anchor, bg, size, finalPos);
            var btn = img.gameObject.AddComponent<Button>();
            btn.onClick.AddListener(() => onClick?.Invoke());
            var txtGo = new GameObject("Label");
            txtGo.transform.SetParent(img.transform, false);
            var txt = txtGo.AddComponent<Text>();
            txt.text = label;
            txt.font = font;
            txt.fontSize = 20;
            txt.alignment = TextAnchor.MiddleCenter;
            txt.color = Color.white;
            txt.rectTransform.anchorMin = Vector2.zero;
            txt.rectTransform.anchorMax = Vector2.one;
            txt.rectTransform.sizeDelta = Vector2.zero;
            return btn;
        }

        private static void CreateHoldButton(Transform parent, string label, Font font, Vector2 pos, Vector2 size, Color bg,
            System.Action onDown, System.Action onUp)
        {
            var img = CreatePanel(parent, "Btn_" + label, new Vector2(1, 0), new Vector2(1, 0), bg, size, pos);
            var hold = img.gameObject.AddComponent<HoldButton>();
            hold.Init(onDown, onUp);
            var txtGo = new GameObject("Label");
            txtGo.transform.SetParent(img.transform, false);
            var txt = txtGo.AddComponent<Text>();
            txt.text = label;
            txt.font = font;
            txt.fontSize = 26;
            txt.fontStyle = FontStyle.Bold;
            txt.alignment = TextAnchor.MiddleCenter;
            txt.color = Color.white;
            txt.rectTransform.anchorMin = Vector2.zero;
            txt.rectTransform.anchorMax = Vector2.one;
            txt.rectTransform.sizeDelta = Vector2.zero;
        }
    }

    public sealed class VirtualJoystick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        private ThirdPersonShooterController player;
        private RectTransform baseRect;
        private RectTransform knobRect;

        public void Init(ThirdPersonShooterController p, RectTransform b, RectTransform k)
        {
            player = p;
            baseRect = b;
            knobRect = k;
        }

        public void OnPointerDown(PointerEventData eventData) => OnDrag(eventData);

        public void OnDrag(PointerEventData eventData)
        {
            if (RectTransformUtility.ScreenPointToLocalPointInRectangle(baseRect, eventData.position, eventData.pressEventCamera, out Vector2 local))
            {
                float radius = baseRect.sizeDelta.x * 0.42f;
                Vector2 clamped = Vector2.ClampMagnitude(local, radius);
                knobRect.anchoredPosition = clamped;
                player?.SetTouchMove(clamped / radius);
            }
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            if (knobRect != null) knobRect.anchoredPosition = Vector2.zero;
            player?.SetTouchMove(Vector2.zero);
        }
    }

    public sealed class AimDragArea : MonoBehaviour, IDragHandler
    {
        private ThirdPersonCamera cam;
        public void Init(ThirdPersonCamera c) => cam = c;
        public void OnDrag(PointerEventData eventData) => cam?.AddLookDelta(eventData.delta);
    }

    public sealed class HoldButton : MonoBehaviour, IPointerDownHandler, IPointerUpHandler
    {
        private System.Action onDown;
        private System.Action onUp;
        public void Init(System.Action down, System.Action up) { onDown = down; onUp = up; }
        public void OnPointerDown(PointerEventData eventData) => onDown?.Invoke();
        public void OnPointerUp(PointerEventData eventData) => onUp?.Invoke();
    }
}
