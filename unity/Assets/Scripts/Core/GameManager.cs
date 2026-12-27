using System;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace AngkorRoyale.Core
{
    public enum MatchState
    {
        Playing,
        Victory,
        Defeated
    }

    /// <summary>
    /// Coordinates match flow, alive count, kills, and restart for Angkor Royale.
    /// </summary>
    public sealed class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        [Header("Match Rules")]
        [SerializeField] private int startingBotCount = 11;

        public MatchState State { get; private set; } = MatchState.Playing;
        public int AliveCount { get; private set; }
        public int PlayerKills { get; private set; }
        public float MatchTime { get; private set; }

        public event Action OnStatsChanged;
        public event Action<MatchState> OnMatchEnded;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Destroy(gameObject);
                return;
            }
            Instance = this;
            AliveCount = startingBotCount + 1;
            Application.targetFrameRate = 60;
        }

        private void Update()
        {
            if (State == MatchState.Playing)
            {
                MatchTime += Time.deltaTime;
            }
        }

        public void SetStartingBots(int count)
        {
            startingBotCount = Mathf.Max(1, count);
            AliveCount = startingBotCount + 1;
            OnStatsChanged?.Invoke();
        }

        public void RegisterElimination(bool wasPlayer, bool killedByPlayer)
        {
            if (State != MatchState.Playing) return;

            AliveCount = Mathf.Max(0, AliveCount - 1);
            if (killedByPlayer && !wasPlayer)
            {
                PlayerKills++;
            }

            OnStatsChanged?.Invoke();

            if (wasPlayer)
            {
                EndMatch(MatchState.Defeated);
            }
            else if (AliveCount <= 1)
            {
                EndMatch(MatchState.Victory);
            }
        }

        private void EndMatch(MatchState result)
        {
            State = result;
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
            OnMatchEnded?.Invoke(result);
        }

        public void RestartMatch()
        {
            Time.timeScale = 1f;
            Scene current = SceneManager.GetActiveScene();
            SceneManager.LoadScene(current.buildIndex);
        }
    }
}
