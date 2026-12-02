using System;
using UnityEngine;

public enum ResourceType
{
    Supplies,
    Morale
}

public class ResourceController
{
    private int currentSupplies;
    public int CurrentSupplies => currentSupplies;
    
    private int currentMorale;
    public int CurrentMorale => currentMorale;
    
    public Action<ResourceType, int> OnChangeResource;
    
    public void Initialize(int startingSupplies, int startingMorale)
    {
        Reset();
        TryUpdateResource(ResourceType.Supplies, startingSupplies);
        TryUpdateResource(ResourceType.Morale, startingMorale);
    }

    public void Reset()
    {
        currentSupplies = 0;
        currentMorale = 0;
    }

    public bool TryUpdateResource(ResourceType resourceType, int amount)
    {
        if (resourceType == ResourceType.Supplies)
        {
            currentSupplies += amount;
            currentSupplies = Mathf.Clamp(currentSupplies, 0, 100);
            OnChangeResource?.Invoke(resourceType, currentSupplies);
            return true;
        }
       
        if (resourceType == ResourceType.Morale)
        {
            currentMorale += amount;
            currentMorale = Mathf.Clamp(currentMorale, 0, 100);
            OnChangeResource?.Invoke(resourceType, currentMorale);
            return true;
        }

        return false;
    }
}
