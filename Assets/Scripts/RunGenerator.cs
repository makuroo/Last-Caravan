using System;
using System.Collections.Generic;
using UnityEngine;

[System.Serializable]
public sealed class GeneratedStage
{
    public int StageIndex { get; }
    public string StageName { get; }
    public string StageDescription { get; }
    public Effects[] ModifierEffects { get; }

    private readonly int _sceneIndex;
    public int SceneIndex => _sceneIndex;
    public GameplayEventSO AssignedEvent { get; }

    public GeneratedStage(
        int stageIndex,
        StageTemplateSO stageTemplate,
        GameplayEventSO assignedEvent)
    {
        StageIndex = stageIndex;
        StageName = stageTemplate.StageName;
        StageDescription = stageTemplate.StageDescription;
        ModifierEffects = stageTemplate.StageEffects;
        AssignedEvent = assignedEvent;
        _sceneIndex = stageTemplate.SceneIndex;
    }
}

public class RunGenerator
{
    private readonly List<StageTemplateSO> _stagePool = new();
    private readonly List<GameplayEventSO> _gameplayEventPool = new();
    private System.Random _rng;
    private int _eventCursor;

    public void Initialize(StageTemplateSO[] stages, GameplayEventSO[] events, int seed)
    {
        _rng = new System.Random(seed);
        _stagePool.Clear();
        _gameplayEventPool.Clear();
        _eventCursor = 0;

        if (stages != null) _stagePool.AddRange(stages);
        if (events != null) _gameplayEventPool.AddRange(events);

        Shuffle(_gameplayEventPool);
    }

    public List<GeneratedStage> GetStageOptions(int stageIndex, int optionCount = 3)
    {
        var options = new List<GeneratedStage>();
        if (_stagePool.Count == 0) return options;

        Shuffle(_stagePool);
        int count = Mathf.Min(optionCount, _stagePool.Count);
        for (int i = 0; i < count; i++)
        {
            GameplayEventSO evt = null;
            if (_gameplayEventPool.Count > 0)
            {
                evt = _gameplayEventPool[_eventCursor % _gameplayEventPool.Count];
                _eventCursor++;
            }

            options.Add(new GeneratedStage(stageIndex, _stagePool[i], evt));
        }

        return options;
    }

    private void Shuffle<T>(List<T> list)
    {
        for (int i = list.Count - 1; i > 0; i--)
        {
            int j = _rng.Next(i + 1);
            (list[i], list[j]) = (list[j], list[i]);
        }
    }
}
