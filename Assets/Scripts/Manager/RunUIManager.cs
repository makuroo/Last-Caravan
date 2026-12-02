using TMPro;
using UnityEngine;
using UnityEngine.UI;

public class RunUIManager : MonoBehaviour
{
    [Header("HUD & Panel Instances")]
    [SerializeField] private GameObject _hudResources;
    [SerializeField] private GameObject _stageSelectPanel;
    [SerializeField] private GameObject _eventCardPanel;
    [SerializeField] private GameObject _stageSummaryPanel;
    [SerializeField] private GameObject _runEndPanel;

    private TMP_Text _stageText;
    private TMP_Text _suppliesLabel;
    private RectTransform _suppliesFill;
    private TMP_Text _moraleLabel;
    private RectTransform _moraleFill;
    private TMP_Text _modifierBadge;

    private void Awake()
    {
        CacheHUDRefs();
        WireStaticButtons();
    }

    private void CacheHUDRefs()
    {
        if (_hudResources == null) return;
        _stageText = FindTMP(_hudResources, "TopBar/StageText");
        _suppliesLabel = FindTMP(_hudResources, "TopBar/SuppliesBlock/Label");
        _suppliesFill = _hudResources.transform.Find("TopBar/SuppliesBlock/BarBg/BarFill") as RectTransform;
        _moraleLabel = FindTMP(_hudResources, "TopBar/MoraleBlock/Label");
        _moraleFill = _hudResources.transform.Find("TopBar/MoraleBlock/BarBg/BarFill") as RectTransform;
        _modifierBadge = FindTMP(_hudResources, "TopBar/ModifierBadge");
    }

    private void WireStaticButtons()
    {
        if (_stageSummaryPanel != null)
        {
            var cont = FindButton(_stageSummaryPanel, "StageSummaryModal/ContinueButton");
            if (cont != null) cont.onClick.AddListener(() => GameFlowManager.Instance.ContinueFromSummary());
        }

        if (_runEndPanel != null)
        {
            var playAgain = FindButton(_runEndPanel, "RunEndModal/ButtonsRow/PlayAgainButton");
            var mainMenu = FindButton(_runEndPanel, "RunEndModal/ButtonsRow/MainMenuButton");
            if (playAgain != null) playAgain.onClick.AddListener(() => GameFlowManager.Instance.RestartRun());
            if (mainMenu != null) mainMenu.onClick.AddListener(() => GameFlowManager.Instance.ReturnToMainMenu());
        }
    }

    public void BindResources(ResourceController rc, RunState state)
    {
        rc.OnChangeResource += OnResourceChanged;
        state.OnResourceMultiplierChanged += OnMultiplierChanged;
        OnResourceChanged(ResourceType.Supplies, rc.CurrentSupplies);
        OnResourceChanged(ResourceType.Morale, rc.CurrentMorale);
        OnMultiplierChanged(ResourceType.Supplies, state.SuppliesDrainMultiplier);
        OnMultiplierChanged(ResourceType.Morale, state.MoraleDrainMultiplier);
    }

    private void OnResourceChanged(ResourceType type, int value)
    {
        float ratio = Mathf.Clamp01(value / 100f);
        if (type == ResourceType.Supplies)
        {
            if (_suppliesLabel != null) _suppliesLabel.text = $"SUPPLIES: {value} / 100";
            if (_suppliesFill != null) _suppliesFill.anchorMax = new Vector2(ratio, 1f);
        }
        else if (type == ResourceType.Morale)
        {
            if (_moraleLabel != null) _moraleLabel.text = $"MORALE: {value} / 100";
            if (_moraleFill != null) _moraleFill.anchorMax = new Vector2(ratio, 1f);
        }
    }

    private void OnMultiplierChanged(ResourceType type, float mult)
    {
        if (type == ResourceType.Supplies && _modifierBadge != null)
            _modifierBadge.text = $"Drain: x{mult:F2}";
    }

    public void UpdateStageHeader(int stageNum, int total, string stageName)
    {
        if (_stageText != null)
            _stageText.text = $"STAGE {stageNum} / {total}  —  {stageName}";
    }

    public void HideAllModals()
    {
        if (_stageSelectPanel != null) _stageSelectPanel.SetActive(false);
        if (_eventCardPanel != null) _eventCardPanel.SetActive(false);
        if (_stageSummaryPanel != null) _stageSummaryPanel.SetActive(false);
        if (_runEndPanel != null) _runEndPanel.SetActive(false);
    }

    public void ShowStageSelect(int stageNum, int totalStages, System.Collections.Generic.List<GeneratedStage> options)
    {
        HideAllModals();
        if (_stageSelectPanel == null) return;
        _stageSelectPanel.SetActive(true);
        SetTMP(_stageSelectPanel, "StageSelectModal/StageTitleText", $"Leg {stageNum} / {totalStages} — Choose Your Route");
        SetTMP(_stageSelectPanel, "StageSelectModal/ModifierBox/ModifierText", "Each path leads to a different biome and risk/reward modifier.");

        var container = _stageSelectPanel.transform.Find("StageSelectModal/RoutesContainer");
        if (container == null) return;

        // Ensure enough buttons exist (clone first child if needed for 3rd option)
        while (container.childCount < options.Count && container.childCount > 0)
        {
            var clone = Instantiate(container.GetChild(0).gameObject, container);
            clone.name = $"RouteButton_{container.childCount - 1}";
        }

        for (int i = 0; i < container.childCount; i++)
        {
            var child = container.GetChild(i).gameObject;
            bool active = i < options.Count;
            child.SetActive(active);
            if (!active) continue;

            var opt = options[i];
            var title = child.transform.Find("TitleText")?.GetComponent<TMP_Text>();
            var sub = child.transform.Find("SubtitleText")?.GetComponent<TMP_Text>();
            if (title != null) title.text = opt.StageName;
            if (sub != null)
            {
                string effectsText = FormatEffects(opt.ModifierEffects);
                sub.text = string.IsNullOrEmpty(effectsText)
                    ? opt.StageDescription
                    : $"{opt.StageDescription}\n<color=#D9A75A>{effectsText}</color>";
            }

            var btn = child.GetComponent<Button>();
            if (btn != null)
            {
                btn.onClick.RemoveAllListeners();
                int idx = i;
                btn.onClick.AddListener(() => GameFlowManager.Instance.SelectStageNode(idx));
            }
        }
    }

    public void ShowEventCard(GameplayEventSO evt)
    {
        HideAllModals();
        if (_eventCardPanel == null || evt == null) return;
        _eventCardPanel.SetActive(true);
        SetTMP(_eventCardPanel, "EventCardModal/EventTitleText", evt.eventName);
        SetTMP(_eventCardPanel, "EventCardModal/DescriptionBox/EventDescriptionText", evt.eventDescription);

        var container = _eventCardPanel.transform.Find("EventCardModal/ChoicesContainer");
        if (container == null) return;

        for (int i = 0; i < container.childCount; i++)
        {
            var child = container.GetChild(i).gameObject;
            bool hasChoice = evt.eventChoices != null && i < evt.eventChoices.Length;
            child.SetActive(hasChoice);
            if (!hasChoice) continue;

            var choice = evt.eventChoices[i];
            var title = child.transform.Find("TitleText")?.GetComponent<TMP_Text>();
            var sub = child.transform.Find("SubtitleText")?.GetComponent<TMP_Text>();
            if (title != null) title.text = choice.ChoiceText;
            if (sub != null) sub.text = choice.GetFormattedString();

            var btn = child.GetComponent<Button>();
            if (btn != null)
            {
                btn.onClick.RemoveAllListeners();
                int idx = i;
                btn.onClick.AddListener(() => GameFlowManager.Instance.SelectEventChoice(idx));
            }
        }
    }

    public void ShowSummary(string stageName, int supplies, int morale, float drainMult)
    {
        HideAllModals();
        if (_stageSummaryPanel == null) return;
        _stageSummaryPanel.SetActive(true);
        SetTMP(_stageSummaryPanel, "StageSummaryModal/StageNameText", $"{stageName} Cleared");
        SetTMP(_stageSummaryPanel, "StageSummaryModal/StatsBox/StatsText",
            $"Supplies: {supplies} / 100\nMorale: {morale} / 100\nActive Drain: x{drainMult:F2}");
    }

    public void ShowRunEnd(bool victory, string reason, int stagesCompleted, int totalStages, int supplies, int morale)
    {
        HideAllModals();
        if (_runEndPanel == null) return;
        _runEndPanel.SetActive(true);
        SetTMP(_runEndPanel, "RunEndModal/OutcomeTitleText", victory ? "CARAVAN ARRIVED" : "CARAVAN LOST");
        SetTMP(_runEndPanel, "RunEndModal/RunSummaryBox/RunSummaryText",
            $"{reason}\n\nStages Completed: {stagesCompleted} / {totalStages}\nFinal Supplies: {supplies}\nFinal Morale: {morale}");
    }

    private static TMP_Text FindTMP(GameObject root, string path) =>
        root.transform.Find(path)?.GetComponent<TMP_Text>();

    private static void SetTMP(GameObject root, string path, string text)
    {
        var t = FindTMP(root, path);
        if (t != null) t.text = text;
    }

    private static Button FindButton(GameObject root, string path) =>
        root.transform.Find(path)?.GetComponent<Button>();

    private static string FormatEffects(Effects[] effects)
    {
        if (effects == null || effects.Length == 0) return string.Empty;
        var list = new System.Collections.Generic.List<string>();
        foreach (var e in effects)
        {
            if (e != null) list.Add(e.GetDescription());
        }
        return string.Join(", ", list);
    }
}
