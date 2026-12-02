using System;
using UnityEngine;

public class RunController : MonoBehaviour
{
    [Header("Run Parameters")]
    [SerializeField] private int _maxStage = 5;
    [SerializeField] private int _startingSupplies = 80;
    [SerializeField] private int _startingMorale = 80;
    [SerializeField] private float _suppliesDrainMultiplier = 1.0f;
    [SerializeField] private float _moraleDrainMultiplier = 1.0f;

    public RunState Runstate { get; } = new();
    public ResourceController ResourceController { get; } = new();

    public Action<RunState> OnRunStart;
    public Action<EndRunTrigger, RunState> OnRunEnd;
    public Action<RunPhase, RunState> OnPhaseChanged;
    public Action<int, RunState> OnStageChange;

    public void StartNewRun()
    {
        Runstate.Reset(_maxStage, _moraleDrainMultiplier, _suppliesDrainMultiplier);
        ResourceController.Initialize(_startingSupplies , _startingMorale);

        OnRunStart?.Invoke(Runstate);
        OnStageChange?.Invoke(Runstate.CurrentStageIndex, Runstate);

        Runstate.CurrentPhase = RunPhase.Title;
        SetPhase(RunPhase.StageSelect);
    }

    public void EnterEventPhase()
    {
        if (Runstate.IsResultPhase || Runstate.CurrentPhase != RunPhase.StageSelect)
            return;

        SetPhase(RunPhase.EventHandling);
    }

    public void HandleEventResult(int currentSupplies, int currentMorale)
    {
        if (Runstate.IsResultPhase)
            return;

        if (currentSupplies <= 0)
        {
            EndRun(RunPhase.Defeat, EndRunTrigger.SuppliesDepleted);
            return;
        }

        if (currentMorale <= 0)
        {
            EndRun(RunPhase.Defeat, EndRunTrigger.MoraleDepleted);
            return;
        }

        SetPhase(RunPhase.Summary);
    }

    public void AdvanceFromStageSummary()
    {
        if (Runstate.IsResultPhase || Runstate.CurrentPhase != RunPhase.Summary)
            return;

        if (Runstate.IsFinalStage)
        {
            EndRun(RunPhase.Victory, EndRunTrigger.StageSuccess);
            return;
        }

        Runstate.CurrentStageIndex++;
        OnStageChange?.Invoke(Runstate.CurrentStageIndex, Runstate);
        SetPhase(RunPhase.StageSelect);
    }

    private void EndRun(RunPhase terminalPhase, EndRunTrigger reason)
    {
        Runstate.CurrentPhase = terminalPhase;
        Runstate.EndTrigger = reason;
        OnRunEnd?.Invoke(reason, Runstate);
        OnPhaseChanged?.Invoke(Runstate.CurrentPhase, Runstate);
    }

    private void SetPhase(RunPhase runPhase)
    {
        if (Runstate.CurrentPhase == runPhase)
            return;

        Runstate.CurrentPhase = runPhase;
        OnPhaseChanged?.Invoke(Runstate.CurrentPhase, Runstate);
    }
}
