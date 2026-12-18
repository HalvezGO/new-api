package controller

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestParseLogStatusQuery(t *testing.T) {
	gin.SetMode(gin.TestMode)

	newContext := func(query string) *gin.Context {
		c, _ := gin.CreateTestContext(httptest.NewRecorder())
		c.Request = httptest.NewRequest(http.MethodGet, "/api/log?"+query, nil)
		return c
	}

	// An absent or malformed value must mean "no filter" (nil); only 0 would hide
	// every in-progress row from the default "all" view.
	assert.Nil(t, parseLogStatusQuery(newContext("")))
	assert.Nil(t, parseLogStatusQuery(newContext("status=abc")))
	assert.Nil(t, parseLogStatusQuery(newContext("status=-1")))
	status := parseLogStatusQuery(newContext("status=1"))
	if assert.NotNil(t, status) {
		assert.Equal(t, 1, *status)
	}
	status = parseLogStatusQuery(newContext("status=2"))
	if assert.NotNil(t, status) {
		assert.Equal(t, 2, *status)
	}
}
