#pragma once
#include <cstdint>
typedef void* SemaphoreHandle_t;
typedef void* TaskHandle_t;
#define pdTRUE 1
#define pdMS_TO_TICKS(x) (x)
inline void vTaskDelay(uint32_t){}
inline int xTaskCreatePinnedToCore(void(*)(void*),const char*,uint32_t,void*,int,TaskHandle_t*,int){return 1;}
