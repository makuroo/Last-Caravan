using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.SceneManagement;

public class GameFlowManager : MonoBehaviour
{
    public static GameFlowManager Instance { get; private set; }

    [Header("Core References")]
    [SerializeField] private RunController _runController;
    [SerializeField] private RunUIManager _uiManager;

    [Header("Procedural Content Pools")]
    [SerializeField] private StageTemplateSO[] _stages;
    [SerializeField] private GameplayEventSO[] _eventPool;

    [Header("Stage Settlement & March")]
    [SerializeField] private int _baseSuppliesDrain = 12;
    [SerializeField] private int _baseMoraleDrain = 10;
    [SerializeField] private float _marchDuration = 1.0f;
    [SerializeField] private float _marchSpeed = 2.5f;

    private readonly RunGenerator _runGenerator = new();
    private List<GeneratedStage> _currentOptions = new();
    private GeneratedStage _activeStage;
    private Coroutine _marchCoroutine;

    private void Awake()
    {
        if (Instance != null && Instance != this)
        {
            Destroy(gameObject);
            return;
        }
        Instance = this;
        DontDestroyOnLoad(gameObject);

        if (_runController == null) _runController = GetComponent<RunController>();
        if (_uiManager == null) _uiManager = GetComponentInChildren<RunUIManager>(true);
    }

    private void OnEnable()
    {
        if (_runController != null)
        {
            _runController.OnPhaseChanged += HandlePhaseChanged;
            _runController.OnStageChange += HandleStageChanged;
            _runController.OnRunEnd += HandleRunEnd;
        }
    }

    private void OnDisable()
    {
        if (_runController != null)
        {
            _runController.OnPhaseChanged -= HandlePhaseChanged;
            _runController.OnStageChange -= HandleStageChanged;
            _runController.OnRunEnd -= HandleRunEnd;
        }
    }

    private void Start()
    {
        StartRun();
    }

    public void StartRun()
    {
        int seed = Environment.TickCount;
        _runGenerator.Initialize(_stages, _eventPool, seed);
        _runController.StartNewRun();
        _uiManager.BindResources(_runController.ResourceController, _runController.Runstate);
    }

    public void RestartRun()
    {
        if (_marchCoroutine != null)
        {
            StopCoroutine(_marchCoroutine);
            _marchCoroutine = null;
        }
        SceneManager.LoadScene(1); // StageSelect
        StartRun();
    }

    public void ReturnToMainMenu()
    {
        if (_marchCoroutine != null)
        {
            StopCoroutine(_marchCoroutine);
            _marchCoroutine = null;
        }
        Destroy(gameObject);
        SceneManager.LoadScene(0); // MainMenu
    }

    public void SelectStageNode(int optionIndex)
    {
        if (optionIndex < 0 || optionIndex >= _currentOptions.Count) return;

        _activeStage = _currentOptions[optionIndex];

        if (_activeStage.ModifierEffects != null)
        {
            foreach (var effect in _activeStage.ModifierEffects)
                effect?.ApplyEffect(_runController);
        }

        _uiManager.UpdateStageHeader(_runController.Runstate.CurrentStageIndex + 1, _runController.Runstate.TotalStages, _activeStage.StageName);
        if (SceneManager.GetActiveScene().buildIndex != _activeStage.SceneIndex)
            SceneManager.LoadScene(_activeStage.SceneIndex);

        _runController.EnterEventPhase();
    }

    public void SelectEventChoice(int choiceIndex)
    {
        var evt = _activeStage?.AssignedEvent;
        if (evt == null || evt.eventChoices == null || choiceIndex >= evt.eventChoices.Length)
            return;

        var choice = evt.eventChoices[choiceIndex];
        if (choice.Effects != null)
        {
            foreach (var effect in choice.Effects)
                effect?.ApplyEffect(_runController);
        }

        int supDrain = Mathf.Max(1, Mathf.RoundToInt(_baseSuppliesDrain * _runController.Runstate.SuppliesDrainMultiplier));
        int morDrain = Mathf.Max(1, Mathf.RoundToInt(_baseMoraleDrain * _runController.Runstate.MoraleDrainMultiplier));
        _runController.ResourceController.TryUpdateResource(ResourceType.Supplies, -supDrain);
        _runController.ResourceController.TryUpdateResource(ResourceType.Morale, -morDrain);

        _runController.HandleEventResult(
            _runController.ResourceController.CurrentSupplies,
            _runController.ResourceController.CurrentMorale
        );
    }

    public void ContinueFromSummary()
    {
        _runController.AdvanceFromStageSummary();
    }

    private void HandleStageChanged(int stageIndex, RunState state)
    {
        _uiManager.UpdateStageHeader(stageIndex + 1, state.TotalStages, "Choose Next Route");
    }

    private void HandlePhaseChanged(RunPhase phase, RunState state)
    {
        int idx = state.CurrentStageIndex;
        string stageName = _activeStage != null ? _activeStage.StageName : $"Stage {idx + 1}";

        switch (phase)
        {
            case RunPhase.StageSelect:
                if (SceneManager.GetActiveScene().buildIndex != 1)
                    SceneManager.LoadScene(1);
                _currentOptions = _runGenerator.GetStageOptions(idx, 3);
                _uiManager.ShowStageSelect(idx + 1, state.TotalStages, _currentOptions);
                break;

            case RunPhase.EventHandling:
                if (_marchCoroutine != null) StopCoroutine(_marchCoroutine);
                _marchCoroutine = StartCoroutine(MarchThenShowEvent());
                break;

            case RunPhase.Summary:
                _uiManager.ShowSummary(
                    stageName,
                    _runController.ResourceController.CurrentSupplies,
                    _runController.ResourceController.CurrentMorale,
                    state.SuppliesDrainMultiplier
                );
                break;
        }
    }

    private void HandleRunEnd(EndRunTrigger trigger, RunState state)
    {
        bool victory = trigger == EndRunTrigger.StageSuccess;
        string reason = trigger switch
        {
            EndRunTrigger.StageSuccess => "The caravan survived all 5 stages!",
            EndRunTrigger.SuppliesDepleted => "Supplies ran out in the wastes.",
            EndRunTrigger.MoraleDepleted => "The caravan lost all hope.",
            _ => "Run ended."
        };
        _uiManager.ShowRunEnd(
            victory,
            reason,
            state.CurrentStageIndex + (victory ? 1 : 0),
            state.TotalStages,
            _runController.ResourceController.CurrentSupplies,
            _runController.ResourceController.CurrentMorale
        );
    }

    private IEnumerator MarchThenShowEvent()
    {
        _uiManager.HideAllModals();
        yield return null;
        var caravan = GameObject.Find("Caravan");
        var cam = Camera.main;
        float elapsed = 0f;
        while (elapsed < _marchDuration)
        {
            float dt = Time.deltaTime;
            elapsed += dt;
            Vector3 step = Vector3.left * (_marchSpeed * dt);
            if (caravan != null) caravan.transform.position += step;
            if (cam != null) cam.transform.position += step;
            yield return null;
        }

        if (_activeStage?.AssignedEvent != null)
            _uiManager.ShowEventCard(_activeStage.AssignedEvent);
    }
}
