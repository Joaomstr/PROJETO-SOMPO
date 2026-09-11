#pragma once
#include "FreeRTOS.h"
inline SemaphoreHandle_t xSemaphoreCreateMutex(){ return (SemaphoreHandle_t)1; }
inline int xSemaphoreTake(SemaphoreHandle_t,uint32_t){ return pdTRUE; }
inline int xSemaphoreGive(SemaphoreHandle_t){ return pdTRUE; }
