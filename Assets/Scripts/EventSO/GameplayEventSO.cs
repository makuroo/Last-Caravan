using System.Collections.Generic;
using UnityEngine;

[System.Serializable]
public struct EventChoice
{
    public string ChoiceText;
    
    [SerializeReference]
    public Effects[] Effects;

    public string GetFormattedString()
    {
        if (Effects == null || Effects.Length == 0)
        {
            return ChoiceText;
        }
        
        List<string> list = new List<string>();
        foreach (Effects effect in Effects)
        {
            list.Add(effect.GetDescription());
        }

        return $"{ChoiceText} ({string.Join(',', list)})";
    }
}

[CreateAssetMenu(fileName = "EventCardSO", menuName = "Scriptable Objects/EventCardSO")]
public class GameplayEventSO : ScriptableObject
{
    public string eventName;
    public string eventDescription;
    public EventChoice[] eventChoices;
}
