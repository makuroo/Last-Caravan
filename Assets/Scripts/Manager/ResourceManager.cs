using System;
using UnityEngine;

public enum ResourceType
{
    Supplies,
    Morale
}

public class ResourceManager : MonoBehaviour
{
    private int currentSupplies;
    public int CurrentSupplies => currentSupplies;

    private int currentMorale;
    public int CurrentMorale => currentMorale;
    
    public Action<ResourceType, int> OnChangeResource;
    
    public static ResourceManager Instance;

    private void Awake()
    {
        if (Instance == null)
        {
            Instance = this;
        }
        else
        {
            Destroy(gameObject);
        }
    }

    public bool TryUpdateResource(ResourceType resourceType, int amount)
    {
        if (resourceType == ResourceType.Supplies)
        {
            currentSupplies += amount;
            currentSupplies = Mathf.Clamp(currentSupplies, 0, 10);
            Debug.Log("Supplies: " + currentSupplies);
            OnChangeResource.Invoke(resourceType, currentSupplies);
            return true;
        }
       
        if (resourceType == ResourceType.Morale)
        {
            currentMorale += amount;
            currentMorale = Mathf.Clamp(currentMorale, 0, 10);
            OnChangeResource.Invoke(resourceType, currentMorale);
            Debug.Log("Morale: " + currentMorale);
        }

        return false;
    }
}
