using System;
using UnityEngine;

public enum RunPhase
{
    Title,
    StageSelect,
    EventHandling,
    Summary,
    Victory,
    Defeat,
}

public enum EndRunTrigger
{
    //early end
    None,
    StageSuccess,
    MoraleDepleted,
    SuppliesDepleted,
}

public class RunState
{
    public int CurrentStageIndex { get; set; }
    public int TotalStages { get; set; } = 5;
    public RunPhase CurrentPhase { get; set; } = RunPhase.Title;
    public EndRunTrigger EndTrigger { get; set; } = EndRunTrigger.None;
    
    public float SuppliesDrainMultiplier { get; set; } = 0.2f;
    public float MoraleDrainMultiplier { get; set; } = 0.2f;

    public Action<ResourceType, float> OnResourceMultiplierChanged;

    public bool IsFinalStage => CurrentStageIndex >= TotalStages - 1;
    public bool IsResultPhase => CurrentPhase == RunPhase.Victory || CurrentPhase == RunPhase.Defeat;

    public void Reset(int totalStages = 5, float moraleDrainMultiplier = .2f, float supplyDrainMultiplier = .2f)
    {
        TotalStages = Math.Max(1, totalStages);
        CurrentStageIndex = 0;
        SuppliesDrainMultiplier = supplyDrainMultiplier;
        OnResourceMultiplierChanged?.Invoke(ResourceType.Supplies, SuppliesDrainMultiplier);
        MoraleDrainMultiplier = moraleDrainMultiplier;
        OnResourceMultiplierChanged?.Invoke(ResourceType.Morale, MoraleDrainMultiplier);
        CurrentPhase = RunPhase.StageSelect;
        EndTrigger = EndRunTrigger.None;
    }
}